import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { hashSync } from 'bcrypt';
import type { Client } from 'pg';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { AppModule } from '../../app.module';
import {
  runAsClinic,
  runAsSystem,
  runAsUser,
} from '../../common/context/request-context';
import { backgroundDone } from '../../common/utils/in-background';
import { PrismaService } from '../../prisma/prisma.service';
import { Browser, outcome } from '../../test/auth/browser';
import { testAppRoleUrl } from '../../test/integration/test-database';
import { connectTestClient } from '../../test/integration/test-pg';
import type { OutgoingEmail } from '../email/email-provider';
import { AuditService } from '../audit/audit.service';
import { EMAIL_PROVIDER } from '../email/email.service';
import { totpCodeAt } from './two-factor/totp';

const PASSWORD = 'Senha-forte1';
const id = (n: number) => `0000000${n}-aaaa-4000-8000-000000000000`;
const [ANA, FER, CARLA, STAFF, MODELO, OUTRA] = [1, 2, 3, 4, 5, 6].map(id);

/** O login no banco de teste, com o papel da API: RLS, SQL e concorrência. */
describe('login no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  const sent: OutgoingEmail[] = [];
  let admin: Client;
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let browser: Browser;

  const clean = async () => {
    // Um aviso ainda sendo gravado trava com a limpeza.
    await backgroundDone();
    await admin.query(
      `TRUNCATE "User", "UserTwoFactor", "Session", "Clinic", "ClinicMember",
                "EmailLog", "EmailSuppression" CASCADE`,
    );
  };
  const rows = async (sql: string) =>
    (await admin.query<Record<string, unknown>>(sql)).rows;
  const member = (
    userId: string,
    clinicId: string,
    role: string,
    isHolder = false,
  ) =>
    admin.query(
      `INSERT INTO "ClinicMember" (id, "clinicId", "userId", role, "isHolder", "updatedAt")
       VALUES (gen_random_uuid(), $1, $2, $3::"ClinicRole", $4, now())`,
      [clinicId, userId, role, isHolder],
    );

  beforeAll(async () => {
    admin = await connectTestClient();
    process.env.DATABASE_URL = testAppRoleUrl();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EMAIL_PROVIDER)
      .useValue({
        name: 'teste',
        send: (email: OutgoingEmail) => {
          sent.push(email);
          return Promise.resolve(email.idempotencyKey);
        },
      })
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false, rawBody: true },
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await clean();
    sent.length = 0;
    browser = new Browser(app);
    const hash = hashSync(PASSWORD, 4);
    for (const [userId, name, role] of [
      [ANA, 'ana', null],
      [FER, 'fernanda', null],
      [CARLA, 'carla', null],
      [STAFF, 'bia', 'SUPER_ADMIN'],
    ]) {
      await admin.query(
        `INSERT INTO "User" (id, name, email, "passwordHash", "platformRole", "updatedAt")
         VALUES ($1, $2::text, $2::text || '@exemplo.com', $3, $4::"PlatformRole", now())`,
        [userId, name, hash, role],
      );
    }
    for (const [clinicId, slug] of [
      [MODELO, 'modelo'],
      [OUTRA, 'outra'],
    ]) {
      await admin.query(
        `INSERT INTO "Clinic" (id, name, slug, "updatedAt") VALUES ($1, $2::text, $2::text, now())`,
        [clinicId, slug],
      );
    }
    await member(ANA, MODELO, 'OWNER', true);
    await member(ANA, OUTRA, 'OWNER');
    await member(FER, MODELO, 'RECEPTION');
    await member(CARLA, OUTRA, 'PROFESSIONAL');
  });

  afterAll(async () => {
    await app.close();
    await clean();
    await admin.end();
    process.env.DATABASE_URL = originalUrl;
  });

  it('entra, escolhe a clínica, renova e sai', async () => {
    const res = await browser.login('ana@exemplo.com', PASSWORD);
    expect(outcome(res)).toBe('200');
    expect(res.body.session).toMatchObject({
      pending: 'CHOOSE_CLINIC',
      clinics: [
        { id: MODELO, isHolder: true },
        { id: OUTRA, isHolder: false },
      ],
    });
    const chosen = await browser.post('/auth/clinic', { clinicId: OUTRA });
    expect(chosen.body).toMatchObject({ pending: null, activeClinicId: OUTRA });
    expect(outcome(await browser.post('/auth/refresh'))).toBe('204');
    expect((await browser.get('/auth/session')).body.activeClinicId).toBe(
      OUTRA,
    );
    const list = await browser.get('/auth/sessions');
    expect(Object.keys((list.body as unknown as object[])[0]).sort()).toEqual([
      'browser',
      'createdAt',
      'current',
      'device',
      'id',
      'ip',
      'lastActivityAt',
      'os',
    ]);
    expect(outcome(await browser.post('/auth/logout'))).toBe('204');

    expect(
      await rows(
        `SELECT "revokedReason", length("tokenHash") AS size FROM "Session"`,
      ),
    ).toEqual([{ revokedReason: 'logout', size: 64 }]);
    expect(
      await rows(
        `SELECT "clinicId" FROM "ClinicMember" WHERE "lastAccessAt" IS NOT NULL`,
      ),
    ).toEqual([{ clinicId: OUTRA }]);
    expect(
      await rows(`SELECT id FROM "User" WHERE "lastLoginAt" IS NOT NULL`),
    ).toEqual([{ id: ANA }]);
  });

  it('cinco renovações juntas: uma troca, e as outras só repetem', async () => {
    await browser.login('fernanda@exemplo.com', PASSWORD);
    const tabs = Array.from({ length: 5 }, () => {
      const tab = new Browser(app);
      browser.jar.forEach((value, name) => tab.jar.set(name, value));
      return tab;
    });

    const results = await Promise.all(
      tabs.map((tab) => tab.post('/auth/refresh')),
    );

    expect(results.map(outcome).sort()).toEqual([
      '204',
      ...Array<string>(4).fill('409 REFRESH_ROTATED'),
    ]);
  });

  it('o mesmo código do 2FA, em pedidos juntos, vale um', async () => {
    await browser.login('bia@exemplo.com', PASSWORD);
    const setup = await browser.post('/auth/two-factor/setup', {});
    const secret = String(setup.body.secret).replaceAll(' ', '');
    // O código de 30 s atrás liga, e o de agora ainda não foi usado.
    const enabled = await browser.post('/auth/two-factor/enable', {
      code: totpCodeAt(secret, Date.now() - 30_000),
    });
    const [recovery] = enabled.body.recoveryCodes as string[];
    const together = async (code: string) => {
      const tabs = await Promise.all(
        [1, 2, 3].map(async (n) => {
          const tab = new Browser(app, `198.51.100.${n}`);
          const { body } = await tab.login('bia@exemplo.com', PASSWORD);
          return () =>
            tab.post('/auth/login/code', { ticket: body.ticket, code });
        }),
      );
      return (await Promise.all(tabs.map((enter) => enter())))
        .map(outcome)
        .sort();
    };
    const once = [
      '200',
      '400 TWO_FACTOR_CODE_INVALID',
      '400 TWO_FACTOR_CODE_INVALID',
    ];

    expect(await together(totpCodeAt(secret, Date.now()))).toEqual(once);
    expect(await together(recovery)).toEqual(once);
    expect(
      await rows(
        `SELECT cardinality("recoveryCodeHashes") AS left FROM "UserTwoFactor"`,
      ),
    ).toEqual([{ left: 9 }]);
    expect((await browser.get('/auth/session')).body.pending).toBeNull();
  });

  it('o link de senha vale uma vez, e o e-mail fica no registro', async () => {
    await browser.login('fernanda@exemplo.com', PASSWORD);
    await browser.post('/auth/password/forgot', {
      email: 'fernanda@exemplo.com',
    });
    while (sent.length === 0) await new Promise((done) => setTimeout(done, 10));
    const token = /#token=([\w-]+)/.exec(sent[0].text)?.[1];
    const reset = (newPassword: string) =>
      browser.post('/auth/password/reset', { token, newPassword });

    const results = await Promise.all([
      reset('Outra-senha2'),
      reset('Terceira-senha3'),
    ]);

    expect(results.map(outcome).sort()).toEqual([
      '204',
      '400 RESET_LINK_INVALID',
    ]);
    expect(outcome(await browser.get('/auth/session'))).toBe(
      '401 SESSION_ENDED',
    );
    const log = async () =>
      rows(
        `SELECT template, status::text FROM "EmailLog" ORDER BY "createdAt"`,
      );
    while ((await log()).some(({ status }) => status === 'PENDING'))
      await new Promise((done) => setTimeout(done, 10));
    expect((await log())[0]).toEqual({
      template: 'password-reset',
      status: 'SENT',
    });
  });

  it('o banco mostra só os colegas da clínica ativa, sem os hashes', async () => {
    const names = async () =>
      (await prisma.user.findMany({ orderBy: { name: 'asc' } })).map(
        ({ name }) => name,
      );
    await expect(runAsClinic(MODELO, names)).resolves.toEqual([
      'ana',
      'fernanda',
    ]);
    await expect(runAsClinic(OUTRA, names)).resolves.toEqual(['ana', 'carla']);
    await expect(runAsUser(FER, names)).resolves.toEqual(['fernanda']);

    const user = await runAsUser(FER, () => prisma.user.findFirstOrThrow());
    expect(user).not.toHaveProperty('passwordHash');
    expect(user).not.toHaveProperty('passwordResetTokenHash');
    const colleagues = await runAsClinic(MODELO, () =>
      prisma.clinicMember.findMany({ include: { user: true } }),
    );
    expect(colleagues).toHaveLength(2);
    expect(JSON.stringify(colleagues)).not.toContain('$2b$');
  });

  describe('troca de e-mail', () => {
    const start = (newEmail: string) =>
      browser.post('/account/email-change', { newEmail, password: PASSWORD });
    const lastText = async () => {
      await backgroundDone();
      return sent.at(-1)?.text ?? '';
    };
    const lastCode = async () => /^\d{6}$/m.exec(await lastText())?.[0];
    const confirm = (code?: string) =>
      browser.post('/account/email-change/confirm', { code });
    const emailOf = async (userId: string) =>
      (await rows(`SELECT email FROM "User" WHERE id = '${userId}'`))[0].email;

    it('confirma uma vez, guarda os dados e o "não fui eu" desfaz', async () => {
      await browser.login('fernanda@exemplo.com', PASSWORD);
      const saved = await browser.patch('/account/profile', {
        name: 'Fernanda Lopes',
        phone: '(11) 97654-3310',
      });
      expect(saved.body).toMatchObject({
        user: {
          name: 'Fernanda Lopes',
          phone: '11976543310',
          theme: 'LIGHT',
          sidebarCollapsed: null,
          passwordChangedAt: null,
        },
        clinics: [{ joinedAt: expect.any(String) as string }],
      });
      expect(JSON.stringify(saved.body)).not.toContain('$2b$');

      await start('nova@exemplo.com');
      const code = await lastCode();
      const results = await Promise.all([confirm(code), confirm(code)]);
      expect(results.filter(({ status }) => status === 200)).toHaveLength(1);
      expect(await emailOf(FER)).toBe('nova@exemplo.com');
      expect((await browser.get('/account/email-change')).body).toEqual({
        pending: null,
      });

      const token = /#token=([\w-]+)/.exec(await lastText())?.[1];
      const undone = await browser.post('/auth/password/not-me', { token });
      expect(outcome(undone)).toBe('200');
      expect(await emailOf(FER)).toBe('fernanda@exemplo.com');
      const actions = await rows(
        `SELECT action FROM "AuditLog" WHERE "actorUserId" = '${FER}' ORDER BY "createdAt"`,
      );
      expect(actions.map(({ action }) => action)).toEqual([
        'access.signed_in',
        'account.profile_updated',
        'account.email_changed',
        'account.email_restored',
      ]);
    });

    // O limite de envios é de cada pessoa, e fica na memória da API.
    it('o e-mail que virou de outra conta no meio é recusado, e nada muda', async () => {
      await browser.login('ana@exemplo.com', PASSWORD);
      await start('nova@exemplo.com');
      const code = await lastCode();
      await admin.query(
        `UPDATE "User" SET email = 'nova@exemplo.com' WHERE id = '${CARLA}'`,
      );

      expect(outcome(await confirm(code))).toBe('409 ALREADY_EXISTS');
      expect(await emailOf(ANA)).toBe('ana@exemplo.com');
      expect(outcome(await browser.get('/auth/session'))).toBe('200');
    });

    it('uma aberta por pessoa, que ninguém mais lê nem grava', async () => {
      await browser.login('carla@exemplo.com', PASSWORD);
      await start('nova@exemplo.com');
      await expect(
        admin.query(
          `INSERT INTO "EmailChangeRequest" (id, "userId", "previousEmail", "newEmail", "codeHash", "expiresAt", "lastSentAt")
           VALUES ('x', '${CARLA}', 'a@b.com', 'c@d.com', 'x', now(), now())`,
        ),
      ).rejects.toMatchObject({ constraint: 'EmailChangeRequest_open_key' });
      for (const run of [
        <T>(read: () => Promise<T>) => runAsUser(ANA, read),
        <T>(read: () => Promise<T>) => runAsClinic(MODELO, read),
      ]) {
        expect(await run(() => prisma.emailChangeRequest.count())).toBe(0);
        const { count } = await run(() =>
          prisma.emailChangeRequest.updateMany({ data: { attempts: 0 } }),
        );
        expect(count).toBe(0);
      }
    });
  });

  it('ninguém grava a conta, a sessão nem o 2FA de outra pessoa', async () => {
    await browser.login('fernanda@exemplo.com', PASSWORD);
    const attack = () =>
      Promise.all([
        prisma.user.updateMany({
          where: { id: FER },
          data: { name: 'invadida' },
        }),
        prisma.session.updateMany({ data: { revokedReason: 'x' } }),
        prisma.session.deleteMany(),
      ]);
    for (const run of [
      () => runAsUser(ANA, attack),
      () => runAsClinic(MODELO, attack),
      () => runAsSystem(attack),
    ]) {
      expect((await run()).map(({ count }) => count)).toEqual([0, 0, 0]);
    }
    await expect(
      runAsClinic(MODELO, () => prisma.session.count()),
    ).resolves.toBe(0);
    await expect(
      runAsUser(ANA, () =>
        prisma.userTwoFactor.create({
          data: { userId: FER, secretEncrypted: 'x' },
        }),
      ),
    ).rejects.toThrow('42501');
  });

  it('a auditoria de cada clínica e a da plataforma ficam separadas', async () => {
    await browser.login('ana@exemplo.com', PASSWORD);
    await browser.post('/auth/clinic', { clinicId: OUTRA });
    await browser.post('/auth/password/change', {
      currentPassword: PASSWORD,
      newPassword: 'Outra-senha2',
    });
    await new Browser(app).login('bia@exemplo.com', PASSWORD);

    const seen = () =>
      prisma.auditLog.findMany({
        orderBy: { createdAt: 'asc' },
        select: { action: true, actorUserId: true },
      });
    const changed = { action: 'account.password_changed', actorUserId: ANA };
    await expect(runAsClinic(MODELO, seen)).resolves.toEqual([changed]);
    await expect(runAsClinic(OUTRA, seen)).resolves.toEqual([
      { action: 'access.signed_in', actorUserId: ANA },
      changed,
    ]);
    await expect(
      runAsSystem(() =>
        prisma.platformAuditLog.findMany({ select: { actorUserId: true } }),
      ),
    ).resolves.toEqual([{ actorUserId: STAFF }]);
  });

  it('dois cliques juntos na mesma clínica são uma entrada', async () => {
    await browser.login('ana@exemplo.com', PASSWORD);
    await Promise.all(
      [1, 2, 3].map(() => browser.post('/auth/clinic', { clinicId: MODELO })),
    );
    expect(await rows('SELECT action FROM "AuditLog"')).toEqual([
      { action: 'access.signed_in' },
    ]);
  });

  it('sem o registro, a ação não vale', async () => {
    await browser.login('fernanda@exemplo.com', PASSWORD);
    const failure = jest
      .spyOn(app.get(AuditService), 'record')
      .mockRejectedValue(new Error('auditoria fora do ar'));
    try {
      const change = await browser.post('/auth/password/change', {
        currentPassword: PASSWORD,
        newPassword: 'Outra-senha2',
      });
      expect(change.status).toBe(500);
      expect(
        (await new Browser(app).login('fernanda@exemplo.com', PASSWORD)).status,
      ).toBe(500);
    } finally {
      failure.mockRestore();
    }
    expect(await rows('SELECT id FROM "Session"')).toHaveLength(1);
    expect(
      outcome(await new Browser(app).login('fernanda@exemplo.com', PASSWORD)),
    ).toBe('200');
  });

  it('uma clínica não vê nem muda a outra, nem os e-mails do sistema', async () => {
    await runAsSystem(() =>
      prisma.emailLog.create({
        data: { to: 'a@b.com', subject: 'x', template: 'x', provider: 'x' },
      }),
    );
    const seen = await runAsClinic(MODELO, () =>
      Promise.all([
        prisma.clinic.findMany({ select: { id: true } }),
        prisma.clinicMember.count({ where: { clinicId: OUTRA } }),
        prisma.emailLog.count(),
        prisma.clinic.updateMany({ where: { id: OUTRA }, data: { name: 'x' } }),
        prisma.clinicMember.deleteMany({ where: { clinicId: OUTRA } }),
      ]),
    );
    expect(seen).toEqual([[{ id: MODELO }], 0, 0, { count: 0 }, { count: 0 }]);
  });

  it.each([
    [
      'e-mail com maiúscula',
      `UPDATE "User" SET email = 'Ana@x.com' WHERE id = '${ANA}'`,
      'User_email_lowercase',
    ],
    [
      'dois titulares',
      `UPDATE "ClinicMember" SET "isHolder" = true, role = 'OWNER' WHERE "userId" = '${FER}'`,
      'ClinicMember_holder_key',
    ],
    [
      'titular que não é dono',
      `UPDATE "ClinicMember" SET "isHolder" = true WHERE "userId" = '${CARLA}'`,
      'ClinicMember_holder_is_owner',
    ],
    [
      'titular desativado',
      `UPDATE "ClinicMember" SET "isActive" = false WHERE "isHolder"`,
      'ClinicMember_holder_is_owner',
    ],
    [
      'recepção que atende',
      `UPDATE "ClinicMember" SET "alsoAttends" = true WHERE "userId" = '${FER}'`,
      'ClinicMember_attends_is_owner',
    ],
    [
      'vínculo repetido',
      `INSERT INTO "ClinicMember" (id, "clinicId", "userId", role, "updatedAt") VALUES ('x', '${MODELO}', '${FER}', 'OWNER', now())`,
      'ClinicMember_clinicId_userId_key',
    ],
  ])('o banco recusa: %s', async (_name, sql, constraint) => {
    await expect(admin.query(sql)).rejects.toMatchObject({ constraint });
  });
});
