import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { AppModule } from '../../app.module';
import { backgroundDone } from '../../common/utils/in-background';
import { Browser, outcome } from '../../test/auth/browser';
import { testAppRoleUrl } from '../../test/integration/test-database';
import { connectTestClient } from '../../test/integration/test-pg';
import { totpCodeAt } from '../auth/two-factor/totp';
import { EMAIL_PROVIDER } from '../email/email.service';
import { SupportAccessStore } from './support-access.store';

const PASSWORD = 'Senha-forte1';
const id = (n: number) => `0000000${n}-dddd-4000-8000-000000000000`;
const [CLINIC, OTHER, ANA, PAULO, FERNANDA, JULIA, PRICES] = [
  ...[1, 2, 3, 4, 5, 6, 7].map(id),
];

/** O acesso de suporte no banco de teste, com o papel da API e o RLS. */
describe('acesso de suporte no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  let admin: Client;
  let app: NestFastifyApplication;
  let julia: Browser;
  const members = new Map<string, string>();

  const rows = async (sql: string, values: unknown[] = []) =>
    (await admin.query<Record<string, unknown>>(sql, values)).rows;
  const clean = async () => {
    await backgroundDone();
    await admin.query(
      `TRUNCATE "User", "Session", "Clinic", "ClinicMember", "PriceTable",
                "Subscription", "SupportAccess", "SupportAccessView",
                "EmailLog", "PlatformAuditLog" CASCADE`,
    );
  };
  const start = (userId: string) =>
    julia.post(`/platform/clinics/${CLINIC}/support-access`, {
      ...{ memberId: members.get(userId), password: PASSWORD },
      reason: 'a agenda não abre',
    });
  const bell = async () => {
    const found = await rows(
      `SELECT u.name, n.title, n.body, n."isFixed" FROM "Notification" n
         JOIN "User" u ON u.id = n."userId"
        WHERE n.category = 'support' ORDER BY n.title, u.name`,
    );
    await admin.query(`DELETE FROM "Notification"`);
    return found;
  };

  beforeAll(async () => {
    admin = await connectTestClient();
    process.env.DATABASE_URL = testAppRoleUrl();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EMAIL_PROVIDER)
      .useValue({ name: 'teste', send: () => Promise.resolve('id') })
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false, rawBody: true },
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });
  afterAll(async () => {
    await clean();
    await app.close();
    await admin.end();
    process.env.DATABASE_URL = originalUrl;
  });
  beforeEach(async () => {
    await clean();
    const passwordHash = await hash(PASSWORD, 4);
    for (const [userId, name, role] of [
      [ANA, 'Ana Lima', null],
      [PAULO, 'Paulo Andrade', null],
      [FERNANDA, 'Fernanda Lopes', null],
      [JULIA, 'Júlia Ramos', 'ATTENDANT'],
    ]) {
      await admin.query(
        `INSERT INTO "User" (id, name, email, "passwordHash", "platformRole", "updatedAt") VALUES ($1, $2, $3, $4, $5::"PlatformRole", now())`,
        [userId, name, `${String(userId)}@exemplo.com`, passwordHash, role],
      );
    }
    await admin.query(
      `INSERT INTO "PriceTable" (id, number, "baseMonthlyCents", "seatMonthlyCents", "semiannualDiscountPct", "annualDiscountPct", "validFrom") VALUES ($1, 1, 7990, 2290, 10, 25, now())`,
      [PRICES],
    );
    for (const [clinicId, slug] of [
      [CLINIC, 'modelo-int'],
      [OTHER, 'outra-int'],
    ]) {
      await admin.query(
        `INSERT INTO "Clinic" (id, name, slug, "updatedAt") VALUES ($1, $2, $2, now())`,
        [clinicId, slug],
      );
      await admin.query(
        `INSERT INTO "Subscription" (id, "clinicId", "priceTableId", status, cycle, seats, "updatedAt") VALUES ($1, $2, $3, 'ACTIVE', 'MONTHLY', 3, now())`,
        [randomUUID(), clinicId, PRICES],
      );
    }
    for (const [clinicId, userId, role, isHolder] of [
      [CLINIC, ANA, 'OWNER', true],
      [CLINIC, PAULO, 'OWNER', false],
      [CLINIC, FERNANDA, 'RECEPTION', false],
      [OTHER, FERNANDA, 'OWNER', true],
    ] as const) {
      const memberId = randomUUID();
      if (clinicId === CLINIC) members.set(userId, memberId);
      await admin.query(
        `INSERT INTO "ClinicMember" (id, "clinicId", "userId", role, "isHolder", "updatedAt") VALUES ($1, $2, $3, $4::"ClinicRole", $5, now())`,
        [memberId, clinicId, userId, role, isHolder],
      );
    }
    julia = new Browser(app, '203.0.113.61');
    await julia.login(`${JULIA}@exemplo.com`, PASSWORD);
    const setup = await julia.post('/auth/two-factor/setup', {});
    await julia.post('/auth/two-factor/enable', {
      code: totpCodeAt(setup.body.secret as string, Date.now()),
    });
    await backgroundDone();
    await admin.query(`DELETE FROM "Notification"`);
  });

  it('entra, altera, troca de pessoa e encerra, com os avisos e a auditoria', async () => {
    expect(outcome(await start(FERNANDA))).toBe('200');
    expect(await bell()).toEqual(
      ['Ana Lima', 'Fernanda Lopes', 'Paulo Andrade'].map((name) => ({
        ...{ name, title: 'Acesso de suporte iniciado', isFixed: true },
        body: 'Júlia Ramos, do suporte da DaskClinic, entrou vendo como Fernanda Lopes (Recepção). Motivo: a agenda não abre.',
      })),
    );
    const { body } = await julia.get('/auth/session');
    // Fernanda tem outra clínica, que não aparece.
    expect(body.clinics).toMatchObject([{ id: CLINIC }]);

    expect(
      outcome(
        await julia.post('/support-access/switch', {
          memberId: members.get(ANA),
        }),
      ),
    ).toBe('200');
    expect((await bell()).map(({ name, title }) => [name, title])).toEqual([
      ['Fernanda Lopes', 'Acesso de suporte encerrado'],
      ['Ana Lima', 'Acesso de suporte iniciado'],
      ['Paulo Andrade', 'Acesso de suporte iniciado'],
    ]);

    expect(
      outcome(
        await julia.post('/support-access/unlock', { password: PASSWORD }),
      ),
    ).toBe('200');
    // A conta da Fernanda é a mesma na outra clínica.
    expect(
      outcome(
        await julia.patch(`/team/members/${members.get(FERNANDA)}`, {
          ...{ password: PASSWORD, name: 'Fernanda L.' },
          email: `${FERNANDA}@exemplo.com`,
        }),
      ),
    ).toBe('200');
    expect(
      await rows(
        `SELECT "clinicId", "actorKind", "actorUserId", "viewedAsUserId" FROM "AuditLog"
          WHERE action = 'team.member_updated' ORDER BY "clinicId"`,
      ),
    ).toEqual([
      {
        ...{ clinicId: CLINIC, actorKind: 'SUPPORT', actorUserId: JULIA },
        viewedAsUserId: ANA,
      },
      {
        ...{ clinicId: OTHER, actorKind: 'SYSTEM', actorUserId: null },
        viewedAsUserId: null,
      },
    ]);

    await backgroundDone();
    await admin.query(`DELETE FROM "Notification"`);
    expect(outcome(await julia.post('/support-access/end'))).toBe('200');
    const ended = await bell();
    expect(ended.map(({ name }) => name)).toEqual([
      'Ana Lima',
      'Paulo Andrade',
    ]);
    expect(ended[0].body).toBe(
      'Júlia Ramos, do suporte da DaskClinic, terminou o acesso em que via como Fernanda L. (Recepção) e Ana Lima (Dono(a) titular). Durou menos de 1 min, com alterações liberadas. Motivo: a agenda não abre.',
    );
    expect(
      await rows(
        `SELECT action FROM "PlatformAuditLog" WHERE action LIKE 'support.%' ORDER BY "createdAt"`,
      ),
    ).toEqual(
      ['started', 'switched', 'unlocked', 'ended'].map((what) => ({
        action: `support.${what}`,
      })),
    );
    const history = await julia.get(
      `/platform/clinics/${CLINIC}/support-access`,
    );
    expect(history.body).toMatchObject({
      total: 1,
      items: [{ wasUnlocked: true, viewed: [{}, { name: 'Ana Lima' }] }],
    });
  });

  it('a varredura termina o que ficou aberto, uma vez só', async () => {
    await start(ANA);
    await bell();
    await admin.query(
      `UPDATE "SupportAccess" SET "startedAt" = now() - interval '21 minutes', "expiresAt" = now() - interval '6 minutes'`,
    );
    const store = app.get(SupportAccessStore);
    const now = new Date();
    const ended = await Promise.all([store.sweep(now), store.sweep(now)]);
    expect(ended.sort()).toEqual([0, 1]);
    expect((await bell()).map(({ name }) => name)).toEqual([
      'Ana Lima',
      'Paulo Andrade',
    ]);
    expect(
      await rows(
        `SELECT "endedReason", "endedAt" = "expiresAt" AS "atTheDeadline" FROM "SupportAccess"`,
      ),
    ).toEqual([{ endedReason: 'EXPIRED', atTheDeadline: true }]);
    expect(outcome(await julia.get('/team'))).toBe('403 SUPPORT_ENDED');
  });

  it('o banco não aceita dois acessos abertos nem um registro sem o acesso', async () => {
    await start(ANA);
    await expect(
      admin.query(
        `INSERT INTO "SupportAccess" (id, "clinicId", "platformUserId", reason, "expiresAt") VALUES ($1, $2, $3, 'x', now())`,
        [randomUUID(), OTHER, JULIA],
      ),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      admin.query(
        `INSERT INTO "AuditLog" (id, "clinicId", "actorKind", "actorUserId", action, category) VALUES ($1, $2, 'SUPPORT', $3, 'x', 'x')`,
        [randomUUID(), CLINIC, JULIA],
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });
});
