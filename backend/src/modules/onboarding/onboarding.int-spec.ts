import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { AppModule } from '../../app.module';
import { backgroundDone } from '../../common/utils/in-background';
import { type Answer, Browser, outcome } from '../../test/auth/browser';
import { testAppRoleUrl } from '../../test/integration/test-database';
import { connectTestClient } from '../../test/integration/test-pg';
import { EMAIL_PROVIDER } from '../email/email.service';
import { INITIAL_HOURS } from '../clinic-settings/initial-settings';
import { INITIAL_CATEGORIES } from '../services/initial-categories';
import type { OnboardingView } from './onboarding-view.service';
import { SUGGESTIONS } from './suggestions';

const PASSWORD = 'Senha-forte1';
const ROOT = '/onboarding';
const id = (n: number) => `0000000${n}-aaaa-4000-8000-000000000000`;
const [CLINIC, OTHER, ANA, BIA, PRICES] = [1, 2, 3, 4, 5].map(id);

/** O passo a passo no banco de teste, com o papel da API e o RLS. */
describe('passo a passo no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  const memberOfAna = randomUUID();
  let admin: Client;
  let app: NestFastifyApplication;
  let ana: Browser;
  /** Dona da outra clínica. */
  let bia: Browser;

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
  const enter = async (userId: string, ip: string) => {
    const browser = new Browser(app, ip);
    const res = await browser.login(`${userId}@exemplo.com`, PASSWORD);
    expect(outcome(res)).toBe('200');
    return browser;
  };
  const saved = (answer: Answer) => {
    expect(outcome(answer)).toBe('200');
    return answer.body as unknown as OnboardingView;
  };
  const get = async (browser: Browser) => saved(await browser.get(ROOT));
  const put = (step: string, body: object) =>
    ana.send('PUT', `${ROOT}/${step}`, body);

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
      [BIA, 'Bia Reis', null],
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
    for (const [clinicId, slug, userId, memberId] of [
      [CLINIC, 'modelo-pp', ANA, memberOfAna],
      [OTHER, 'outra-pp', BIA, randomUUID()],
    ]) {
      await admin.query(
        `INSERT INTO "Clinic" (id, name, slug, "updatedAt") VALUES ($1, $2, $2, now())`,
        [clinicId, slug],
      );
      await admin.query(
        `INSERT INTO "Subscription" (id, "clinicId", "priceTableId", status, cycle, seats, "updatedAt") VALUES ($1, $2, $3, 'ACTIVE', 'MONTHLY', 3, now())`,
        [randomUUID(), clinicId, PRICES],
      );
      await admin.query(
        `INSERT INTO "ClinicMember" (id, "clinicId", "userId", role, "isHolder", "updatedAt") VALUES ($1, $2, $3, 'OWNER', true, now())`,
        [memberId, clinicId, userId],
      );
      for (const { weekday, opensAt, closesAt } of INITIAL_HOURS) {
        await admin.query(
          `INSERT INTO "BusinessHours" (id, "clinicId", weekday, "opensAt", "closesAt") VALUES ($1, $2, $3, $4, $5)`,
          [randomUUID(), clinicId, weekday, opensAt, closesAt],
        );
      }
      for (const { sortOrder, name } of INITIAL_CATEGORIES) {
        await admin.query(
          `INSERT INTO "ServiceCategory" (id, "clinicId", "sortOrder", name, "updatedAt") VALUES ($1, $2, $3, $4, now())`,
          [randomUUID(), clinicId, sortOrder, name],
        );
      }
    }
    ana = await enter(ANA, '203.0.113.91');
    bia = await enter(BIA, '203.0.113.92');
  });

  it('do primeiro ao último passo, cada clínica com o seu', async () => {
    saved(await put('type', { type: 'FACIAL_HARMONIZATION' }));
    saved(await put('clinic', { name: 'Clínica Nova', instagram: '@Nova' }));
    const monday = { opensAt: '09:00', closesAt: '19:00' };
    saved(await put('hours', { week: [{ weekday: 1, periods: [monday] }] }));
    saved(
      await put('attending', {
        ...{ alsoAttends: true, displayName: 'Dra. Ana 💉' },
        ...{ specialty: null, color: '#2E9E5B' },
      }),
    );
    const services = SUGGESTIONS.FACIAL_HARMONIZATION.map(
      ({ key, showOnline: _, ...rest }) => ({ ...rest, suggestion: key }),
    );
    saved(await put('services', { services }));
    const person = { name: 'Carla', email: 'carla.pp@exemplo.com' };
    const view = saved(
      await ana.post(`${ROOT}/invites`, {
        people: [{ ...person, role: 'PROFESSIONAL' }],
      }),
    );
    expect(view).toMatchObject({
      ...{ step: 7, isCompleted: false, seats: { others: ['Carla'] } },
      clinic: { instagram: 'nova', type: 'FACIAL_HARMONIZATION' },
      attending: { alsoAttends: true, displayName: 'Dra. Ana 💉' },
    });
    expect(view.services.map(({ name }) => name)).toEqual(
      services.map(({ name }) => name),
    );
    expect(
      await rows(
        `SELECT weekday, "opensAt" FROM "WorkSchedule" ORDER BY weekday LIMIT 2`,
      ),
    ).toEqual([
      { weekday: 1, opensAt: '09:00' },
      { weekday: 2, opensAt: '08:00' },
    ]);
    expect(
      await rows(
        `SELECT count(*)::int AS n FROM "ProfessionalService" WHERE "isActive"`,
      ),
    ).toEqual([{ n: 5 }]);
    expect(saved(await ana.post(`${ROOT}/complete`, {})).isCompleted).toBe(
      true,
    );
    expect(await get(bia)).toMatchObject({
      ...{ step: 1, services: [], invites: [], isCompleted: false },
    });
    const logs = await rows(
      `SELECT DISTINCT "clinicId", "actorUserId" FROM "AuditLog"
        WHERE action LIKE ANY (ARRAY['clinic.%', 'service.%', 'team.%', 'professional.%'])`,
    );
    expect(logs).toEqual([{ clinicId: CLINIC, actorUserId: ANA }]);
  });

  it('um serviço recusado desfaz todos os da lista', async () => {
    const service = (name: string) => ({
      ...{ name, durationMinutes: 30, priceCents: 0, isOffered: true },
    });
    const refused = await put('services', {
      services: [service('Um'), service('Dois'), service(' UM ')],
    });
    expect(refused.body.error?.details.fields).toEqual({
      'services.2.name': ['Já existe um serviço com esse nome.'],
    });
    expect(await rows(`SELECT id FROM "Service"`)).toEqual([]);
    expect(await get(ana)).toMatchObject({ step: 1 });
  });

  it('o banco recusa um passo ou um Instagram que não existe', async () => {
    for (const change of [
      `"onboardingStep" = 0`,
      `"onboardingStep" = 8`,
      `"instagram" = '@nova'`,
      `"instagram" = ''`,
    ]) {
      await expect(
        admin.query(`UPDATE "Clinic" SET ${change} WHERE id = $1`, [CLINIC]),
      ).rejects.toMatchObject({ code: '23514' });
    }
  });
});
