import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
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
import { EMAIL_PROVIDER } from '../email/email.service';
import type { TeamView } from './team-view.service';

const PASSWORD = 'Senha-forte1';
const id = (n: number) => `0000000${n}-eeee-4000-8000-000000000000`;
const [CLINIC, OTHER_CLINIC, ANA, FERNANDA, TERMS, PRIVACY, PRICES] = [
  1, 2, 3, 4, 5, 6, 7,
].map(id);

/** A equipe no banco de teste, com o papel da API: RLS e concorrência. */
describe('equipe no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  const sent: OutgoingEmail[] = [];
  let admin: Client;
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let ana: Browser;

  const clean = async () => {
    await backgroundDone();
    await admin.query(
      `TRUNCATE "User", "Session", "Clinic", "ClinicMember", "ClinicInvite",
                "SeatChange", "PriceTable", "Subscription",
                "LegalDocumentVersion", "EmailLog" CASCADE`,
    );
  };
  const rows = async (sql: string) =>
    (await admin.query<Record<string, unknown>>(sql)).rows;
  const addPerson = (userId: string, email: string, passwordHash: string) =>
    admin.query(
      `INSERT INTO "User" (id, name, email, "passwordHash", "updatedAt") VALUES ($1, $2, $2, $3, now())`,
      [userId, email, passwordHash],
    );
  const addMember = (
    clinic: string,
    userId: string,
    role: string,
    isHolder = role === 'OWNER',
  ) =>
    admin.query(
      `INSERT INTO "ClinicMember" (id, "clinicId", "userId", role, "isHolder", "updatedAt")
       VALUES ($1, $2, $3, $4::"ClinicRole", $5, now())`,
      [randomUUID(), clinic, userId, role, isHolder],
    );
  const invite = (email: string, role = 'PROFESSIONAL') =>
    ana.post('/team/invites', { name: 'Pessoa', email, role });
  const tokenOf = async (email: string) => {
    await backgroundDone();
    const mail = sent.filter(({ to }) => to === email).at(-1);
    return /convite#token=(\S+)/.exec(mail?.text ?? '')?.[1] ?? '';
  };
  const accept = (token: string, from = new Browser(app)) =>
    from.post('/auth/invite/accept', {
      ...{ token, name: 'Pessoa Nova', password: PASSWORD },
      acceptedVersionIds: [TERMS, PRIVACY],
    });
  const view = async () => (await ana.get('/team')).body as unknown as TeamView;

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
    const passwordHash = await hash(PASSWORD, 4);
    await admin.query(
      `INSERT INTO "Clinic" (id, name, slug, "updatedAt") VALUES ($1, 'Clínica Modelo', 'modelo', now()), ($2, 'Outra', 'outra', now())`,
      [CLINIC, OTHER_CLINIC],
    );
    await addPerson(ANA, 'ana@exemplo.com', passwordHash);
    await addPerson(FERNANDA, 'fernanda@exemplo.com', passwordHash);
    await addMember(CLINIC, ANA, 'OWNER');
    await addMember(CLINIC, FERNANDA, 'RECEPTION');
    for (const [versionId, kind] of [
      [TERMS, 'TERMS_OF_USE'],
      [PRIVACY, 'PRIVACY_POLICY'],
    ]) {
      await admin.query(
        `INSERT INTO "LegalDocumentVersion" (id, kind, version, body, "changeSummary", "effectiveAt")
         VALUES ($1, $2::"LegalDocumentKind", 1, 'x', 'x', now() - interval '1 day')`,
        [versionId, kind],
      );
      await admin.query(
        `INSERT INTO "LegalAcceptance" (id, "versionId", "userId", "clinicId") VALUES ($1, $2, $3, $4)`,
        [randomUUID(), versionId, ANA, CLINIC],
      );
    }
    await admin.query(
      `INSERT INTO "PriceTable" (id, number, "baseMonthlyCents", "seatMonthlyCents", "semiannualDiscountPct", "annualDiscountPct", "validFrom")
       VALUES ($1, 1, 7990, 2290, 10, 25, now() - interval '1 day')`,
      [PRICES],
    );
    await admin.query(
      `INSERT INTO "Subscription" (id, "clinicId", "priceTableId", status, cycle, seats, "trialStartedAt", "trialEndsAt", "updatedAt")
       VALUES ($1, $2, $3, 'TRIAL', 'MONTHLY', 1, now(), now() + interval '7 days', now())`,
      [randomUUID(), CLINIC, PRICES],
    );
    ana = new Browser(app);
    expect(outcome(await ana.login('ana@exemplo.com', PASSWORD))).toBe('200');
  });

  afterAll(async () => {
    await app.close();
    await clean();
    await admin.end();
    process.env.DATABASE_URL = originalUrl;
  });

  it('convida, aceita e a pessoa nova entra na clínica', async () => {
    expect(outcome(await invite('nova1@exemplo.com'))).toBe('200');
    const theirs = new Browser(app);
    const res = await accept(await tokenOf('nova1@exemplo.com'), theirs);
    expect(outcome(res)).toBe('200');
    expect(outcome(await theirs.get('/auth/session'))).toBe('200');
    expect(outcome(await theirs.get('/team'))).toBe('403 FORBIDDEN');
    expect((await view()).seats).toMatchObject({ total: 1, used: 1 });
    expect(
      await rows(`SELECT id FROM "LegalAcceptance" WHERE "userId" <> '${ANA}'`),
    ).toHaveLength(2);
  });

  it('quem já tem conta em outra clínica entra com a senha dela', async () => {
    const userId = randomUUID();
    await addPerson(userId, 'dona@exemplo.com', await hash(PASSWORD, 4));
    await addMember(OTHER_CLINIC, userId, 'OWNER');
    await invite('dona@exemplo.com');
    const theirs = new Browser(app);
    const res = await theirs.post('/auth/invite/accept-with-account', {
      token: await tokenOf('dona@exemplo.com'),
      password: PASSWORD,
      acceptedVersionIds: [TERMS, PRIVACY],
    });
    expect(outcome(res)).toBe('200');
    expect(res.body.session).toMatchObject({ activeClinicId: CLINIC });
    expect(res.body.session?.clinics).toHaveLength(2);
  });

  it('a última vaga não vai para duas pessoas ao mesmo tempo', async () => {
    const results = await Promise.all(
      ['a', 'b', 'c'].map((name) => invite(`${name}@exemplo.com`)),
    );
    expect(results.map(outcome).sort()).toEqual([
      '200',
      '409 NO_FREE_SEAT',
      '409 NO_FREE_SEAT',
    ]);
    expect((await view()).seats.used).toBe(1);
  });

  it('dois cliques em "Aumentar" criam uma vaga só', async () => {
    const results = await Promise.all(
      [2, 2, 2].map((seats) => ana.post('/team/seats', { seats })),
    );
    expect(results.map(outcome)).toEqual(['200', '200', '200']);
    expect(
      await rows(`SELECT "fromSeats", "toSeats" FROM "SeatChange"`),
    ).toEqual([{ fromSeats: 1, toSeats: 2 }]);
  });

  it('dois aceites do mesmo link criam uma conta só', async () => {
    await invite('nova5@exemplo.com');
    const token = await tokenOf('nova5@exemplo.com');
    const outcomes = (await Promise.all([accept(token), accept(token)])).map(
      outcome,
    );
    expect(outcomes.filter((item) => item === '200')).toHaveLength(1);
    expect(outcomes.join()).not.toContain('500');
    expect(
      await rows(`SELECT id FROM "User" WHERE email = 'nova5@exemplo.com'`),
    ).toHaveLength(1);
  });

  it('o mesmo e-mail convidado duas vezes junto vira um convite só', async () => {
    const outcomes = (
      await Promise.all([
        invite('nova6@exemplo.com', 'RECEPTION'),
        invite('nova6@exemplo.com', 'RECEPTION'),
      ])
    ).map(outcome);
    expect(outcomes.sort()).toEqual(['200', '409 ALREADY_EXISTS']);
  });

  it('muda papel, dados e e-mail, desativa e reativa pela API', async () => {
    const memberId = (await view()).members.find(({ isMe }) => !isMe)?.id ?? '';
    const path = `/team/members/${memberId}`;
    for (const res of [
      await ana.post(`${path}/role`, { role: 'PROFESSIONAL' }),
      await ana.patch(path, {
        ...{ name: 'Fernanda Lopes', phone: '11976543310' },
        ...{ email: 'fernanda.nova@exemplo.com', password: PASSWORD },
      }),
      await ana.post(`${path}/deactivate`),
      await ana.post(`${path}/reactivate`),
    ]) {
      expect(outcome(res)).toBe('200');
    }
    expect((await view()).members.find(({ isMe }) => !isMe)).toMatchObject({
      name: 'Fernanda Lopes',
      role: 'PROFESSIONAL',
      isActive: true,
      email: 'fernanda@exemplo.com',
      pendingEmail: 'fernanda.nova@exemplo.com',
    });
    expect(outcome(await ana.del(`${path}/email-change`))).toBe('200');
    expect((await view()).members.at(-1)?.pendingEmail).toBeNull();
  });

  it('desliga o 2FA e cria com senha temporária pela API', async () => {
    await admin.query(
      `INSERT INTO "UserTwoFactor" ("userId", "secretEncrypted", "enabledAt", "updatedAt") VALUES ($1, 'x', now(), now())`,
      [FERNANDA],
    );
    const memberId = (await view()).members.find(({ isMe }) => !isMe)?.id;
    expect(
      outcome(
        await ana.post(`/team/members/${memberId}/two-factor/disable`, {
          password: PASSWORD,
        }),
      ),
    ).toBe('200');
    expect(await rows(`SELECT * FROM "UserTwoFactor"`)).toEqual([]);
    const res = await ana.post('/team/members', {
      ...{ name: 'Lucas', email: 'lucas@exemplo.com', role: 'RECEPTION' },
      tempPassword: 'Provisoria#3',
    });
    expect(outcome(res)).toBe('200');
    const lucas = (await view()).members.find(({ name }) => name === 'Lucas');
    expect(
      outcome(
        await ana.post(`/team/members/${lucas?.id}/temp-password`, {
          tempPassword: 'Segunda#Vez4',
        }),
      ),
    ).toBe('200');
    expect(
      outcome(
        await new Browser(app).login('lucas@exemplo.com', 'Segunda#Vez4'),
      ),
    ).toBe('200');
  });

  it('os convites e o histórico de vagas são só da clínica', async () => {
    await invite('nova9@exemplo.com');
    await ana.post('/team/seats', { seats: 2 });
    const count = async () => [
      await prisma.clinicInvite.count(),
      await prisma.seatChange.count(),
    ];
    expect(await runAsClinic(CLINIC, count)).toEqual([1, 1]);
    expect(await runAsClinic(OTHER_CLINIC, count)).toEqual([0, 0]);
    expect(await runAsUser(ANA, count)).toEqual([0, 0]);
    // A plataforma acompanha as vagas e os convites de cada clínica.
    expect(await runAsSystem(count)).toEqual([1, 1]);
    await expect(
      runAsClinic(CLINIC, () =>
        prisma.seatChange.updateMany({ data: { toSeats: 9 } }),
      ),
    ).rejects.toThrow();
  });

  describe('titularidade', () => {
    /** Outro em cada teste: o limite dos pedidos fica na memória. */
    let pauloId: string;
    let paulo: Browser;
    let requestId: string;
    const answer = (from: Browser, how: string, body: object = {}) =>
      from.post(`/ownership/requests/${requestId}/${how}`, body);
    const holders = () =>
      rows(
        `SELECT "userId" FROM "ClinicMember" WHERE "clinicId" = '${CLINIC}' AND "isHolder"`,
      );

    beforeEach(async () => {
      pauloId = randomUUID();
      await addPerson(pauloId, 'paulo@exemplo.com', await hash(PASSWORD, 4));
      await addMember(CLINIC, pauloId, 'OWNER', false);
      for (const versionId of [TERMS, PRIVACY]) {
        await admin.query(
          `INSERT INTO "LegalAcceptance" (id, "versionId", "userId", "clinicId") VALUES ($1, $2, $3, $4)`,
          [randomUUID(), versionId, pauloId, CLINIC],
        );
      }
      paulo = new Browser(app);
      expect(outcome(await paulo.login('paulo@exemplo.com', PASSWORD))).toBe(
        '200',
      );
      const [{ id: memberId }] = await rows(
        `SELECT id FROM "ClinicMember" WHERE "userId" = '${pauloId}'`,
      );
      const asked = await ana.post('/ownership/requests', {
        ...{ memberId, password: PASSWORD },
      });
      expect(outcome(asked)).toBe('200');
      [{ id: requestId }] = (await rows(
        `SELECT id FROM "OwnershipTransfer"`,
      )) as { id: string }[];
    });

    it('o aceite, o cancelamento e o aceite repetido, juntos: vale um só', async () => {
      const results = await Promise.all([
        answer(paulo, 'accept', { password: PASSWORD }),
        answer(ana, 'cancel'),
        answer(paulo, 'accept', { password: PASSWORD }),
      ]);
      const done = results.map(outcome);
      expect(done.filter((item) => item === '200')).toHaveLength(1);
      const isPaulo = done[1] !== '200';
      expect(await holders()).toEqual([{ userId: isPaulo ? pauloId : ANA }]);
    });

    it('aceito, quem passou perde na hora o que é só de titular', async () => {
      await answer(paulo, 'accept', { password: PASSWORD });
      expect(outcome(await ana.post('/team/seats', { seats: 2 }))).toBe(
        '403 FORBIDDEN',
      );
      expect(outcome(await paulo.post('/team/seats', { seats: 2 }))).toBe(
        '200',
      );
      await backgroundDone();
      expect(
        await rows(`SELECT kind FROM "Notification" WHERE "userId" = '${ANA}'`),
      ).toEqual([{ kind: 'team.ownership_accepted' }]);
    });

    it('outra clínica não vê o pedido', async () => {
      const count = () => prisma.ownershipTransfer.count();
      expect(await runAsClinic(CLINIC, count)).toBe(1);
      expect(await runAsClinic(OTHER_CLINIC, count)).toBe(0);
    });
  });

  it('dois donos ligam o mesmo 2FA juntos: uma linha e um aviso', async () => {
    const require = () =>
      ana.post('/team/two-factor-requirement', {
        ...{ role: 'RECEPTION', required: true, password: PASSWORD },
      });
    const results = await Promise.all([require(), require()]);
    expect(results.map(outcome)).toEqual(['200', '200']);
    await backgroundDone();
    expect(await rows(`SELECT id FROM "TwoFactorRequirement"`)).toHaveLength(1);
    expect(
      await rows(
        `SELECT id FROM "Notification" WHERE "userId" = '${FERNANDA}'`,
      ),
    ).toHaveLength(1);
    const fernanda = new Browser(app);
    const { body } = await fernanda.login('fernanda@exemplo.com', PASSWORD);
    expect(body.session).toMatchObject({
      pending: 'SETUP_TWO_FACTOR',
      setupNeedsPassword: false,
    });
  });
});
