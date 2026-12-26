import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { configureApp, createFastifyAdapter } from '../../../app.factory';
import { AppModule } from '../../../app.module';
import {
  runAsClinic,
  runAsUser,
} from '../../../common/context/request-context';
import { backgroundDone } from '../../../common/utils/in-background';
import { PrismaService } from '../../../prisma/prisma.service';
import { Browser, outcome } from '../../../test/auth/browser';
import { testAppRoleUrl } from '../../../test/integration/test-database';
import { connectTestClient } from '../../../test/integration/test-pg';
import type { OutgoingEmail } from '../../email/email-provider';
import { EMAIL_PROVIDER } from '../../email/email.service';
import { INITIAL_TAGS } from '../../patients/initial-tags';
import { INITIAL_CATEGORIES } from '../../services/initial-categories';

const PASSWORD = 'Senha-forte1';
const id = (n: number) => `0000000${n}-dddd-4000-8000-000000000000`;
const VERSIONS = [1, 2, 3].map(id);
const PRICES = id(4);

/** O cadastro no banco de teste, com o papel da API: RLS e concorrência. */
describe('cadastro no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  const sent: OutgoingEmail[] = [];
  let admin: Client;
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let browser: Browser;

  const clean = async () => {
    await backgroundDone();
    await admin.query(
      `TRUNCATE "User", "Session", "Clinic", "ClinicMember", "PendingSignup",
                "PriceTable", "Subscription", "LegalDocumentVersion",
                "EmailLog" CASCADE`,
    );
  };
  const rows = async (sql: string) =>
    (await admin.query<Record<string, unknown>>(sql)).rows;
  const start = async (email: string, clinicName = 'Clínica Nova') => {
    const { body } = await browser.post('/auth/signup', {
      name: 'Júlia Prado',
      email,
      password: PASSWORD,
      clinicName,
      seats: 2,
      acceptedVersionIds: VERSIONS,
    });
    await backgroundDone();
    const text = sent.at(-1)?.text ?? '';
    return {
      ticket: body.ticket as string,
      code: /^\d{6}$/m.exec(text)?.[0] ?? '',
      token: /#token=(\S+)/.exec(text)?.[1] ?? '',
    };
  };
  const confirm = (
    { ticket, code }: { ticket: string; code: string },
    from = new Browser(app),
  ) => from.post('/auth/signup/confirm', { ticket, code });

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
    for (const [i, kind] of [
      'TERMS_OF_USE',
      'PRIVACY_POLICY',
      'DATA_PROCESSING_AGREEMENT',
    ].entries()) {
      await admin.query(
        `INSERT INTO "LegalDocumentVersion" (id, kind, version, body, "changeSummary", "effectiveAt")
         VALUES ($1, $2::"LegalDocumentKind", 1, 'x', 'x', now() - interval '1 day')`,
        [VERSIONS[i], kind],
      );
    }
    await admin.query(
      `INSERT INTO "PriceTable" (id, number, "baseMonthlyCents", "seatMonthlyCents", "semiannualDiscountPct", "annualDiscountPct", "validFrom")
       VALUES ($1, 1, 7990, 2290, 10, 25, now() - interval '1 day')`,
      [PRICES],
    );
  });

  afterAll(async () => {
    await app.close();
    await clean();
    await admin.end();
    process.env.DATABASE_URL = originalUrl;
  });

  it('cria tudo numa transação, e a pessoa já entra na clínica dela', async () => {
    const signup = await start('julia@exemplo.com');
    const res = await confirm(signup, browser);
    expect(outcome(res)).toBe('200');
    expect(res.body.session).toMatchObject({
      pending: null,
      clinics: [{ slug: 'clinica-nova', isHolder: true, alsoAttends: false }],
    });
    const clinicId = res.body.session?.activeClinicId as string;
    expect(outcome(await browser.get('/auth/session'))).toBe('200');
    expect(await rows(`SELECT * FROM "Subscription"`)).toMatchObject([
      { clinicId, status: 'TRIAL', cycle: 'MONTHLY', seats: 2 },
    ]);
    expect(await rows(`SELECT id FROM "LegalAcceptance"`)).toHaveLength(3);
    expect(await rows(`SELECT id FROM "PendingSignup"`)).toEqual([]);
    // Nasce com os parâmetros no padrão, aberta de segunda a sexta e com as
    // categorias de serviços e as etiquetas dos pacientes.
    expect(await rows(`SELECT * FROM "ClinicSettings"`)).toMatchObject([
      { clinicId, arrivalAlertMinutes: 15 },
    ]);
    expect(
      await rows(
        `SELECT weekday, "opensAt", "closesAt" FROM "BusinessHours" ORDER BY weekday`,
      ),
    ).toEqual(
      [1, 2, 3, 4, 5].map((weekday) => ({
        ...{ weekday, opensAt: '08:00', closesAt: '18:00' },
      })),
    );
    expect(
      await rows(
        `SELECT "clinicId", "sortOrder", name FROM "ServiceCategory" ORDER BY "sortOrder"`,
      ),
    ).toEqual(
      INITIAL_CATEGORIES.map((category) => ({ clinicId, ...category })),
    );
    const tags = await rows(`SELECT "clinicId", name FROM "PatientTag"`);
    expect(tags.map(({ name }) => name).sort()).toEqual(
      [...INITIAL_TAGS].sort(),
    );
    expect(tags.every((tag) => tag.clinicId === clinicId)).toBe(true);
    expect(
      await rows(
        `SELECT action, "clinicId" FROM "PlatformAuditLog" WHERE "clinicId" IS NOT NULL`,
      ),
    ).toEqual([{ action: 'clinic.created', clinicId }]);
  });

  it('dois cliques, ou o código e o link juntos, criam uma clínica só', async () => {
    const signup = await start('julia@exemplo.com');
    const link = new Browser(app).post('/auth/signup/link', {
      token: signup.token,
      password: PASSWORD,
    });
    const results = await Promise.all([confirm(signup), confirm(signup), link]);
    const outcomes = results.map(outcome);
    expect(outcomes.filter((item) => item === '200')).toHaveLength(1);
    expect(outcomes.join()).not.toContain('500');
    expect(await rows(`SELECT id FROM "Clinic"`)).toHaveLength(1);
    expect(await rows(`SELECT id FROM "User"`)).toHaveLength(1);
  });

  it('dois cadastros do mesmo e-mail, confirmados juntos, criam uma conta só', async () => {
    const first = await start('julia@exemplo.com', 'Primeira');
    const second = await start('julia@exemplo.com', 'Segunda');
    const outcomes = (await Promise.all([confirm(first), confirm(second)])).map(
      outcome,
    );
    expect(outcomes.sort()).toEqual(['200', '409 SIGNUP_MISSING']);
    expect(await rows(`SELECT id FROM "Clinic"`)).toHaveLength(1);
  });

  it('nomes iguais ao mesmo tempo ganham endereços diferentes', async () => {
    const signups = [];
    for (const n of [1, 2, 3]) signups.push(await start(`p${n}@exemplo.com`));
    const results = await Promise.all(signups.map((item) => confirm(item)));
    expect(results.map(outcome)).toEqual(['200', '200', '200']);
    expect(await rows(`SELECT slug FROM "Clinic" ORDER BY slug`)).toEqual([
      { slug: 'clinica-nova' },
      { slug: 'clinica-nova-2' },
      { slug: 'clinica-nova-3' },
    ]);
  });

  it('o nome que uma clínica largou há menos de 90 dias não é dado a outra', async () => {
    const clinicId = randomUUID();
    await admin.query(
      `INSERT INTO "Clinic" (id, name, slug, "updatedAt") VALUES ($1, 'Mudou', 'mudou', now())`,
      [clinicId],
    );
    await admin.query(
      `INSERT INTO "User" (id, name, email, "passwordHash", "updatedAt") VALUES ($1, 'Rui', 'rui@exemplo.com', 'x', now())`,
      [clinicId],
    );
    const reserve = (from: string, until: string) =>
      admin.query(
        `INSERT INTO "ClinicSlugChange" (id, "clinicId", "fromSlug", "toSlug", "reservedUntil", "changedById") VALUES ($1, $2, $3, 'mudou', now() + $4::interval, $5)`,
        [randomUUID(), clinicId, from, until, clinicId],
      );
    await reserve('clinica-nova', '1 day');
    await reserve('clinica-nova-2', '-1 day');
    const signup = await start('lia@exemplo.com');
    expect((await confirm(signup)).body.session?.clinics).toMatchObject([
      { slug: 'clinica-nova-2' },
    ]);
  });

  it('a assinatura só é lida pela clínica dela, e a API não muda preços nem vagas', async () => {
    const res = await confirm(await start('rls@exemplo.com'));
    const clinicId = res.body.session?.activeClinicId as string;
    const count = () => prisma.subscription.count();
    expect(await runAsClinic(clinicId, count)).toBe(1);
    expect(await runAsClinic(randomUUID(), count)).toBe(0);
    await runAsUser(res.body.session?.user.id as string, async () => {
      await expect(
        prisma.priceTable.create({
          data: {
            number: 1,
            baseMonthlyCents: 1,
            seatMonthlyCents: 1,
            semiannualDiscountPct: 0,
            annualDiscountPct: 0,
            validFrom: new Date(),
          },
        }),
      ).rejects.toThrow();
    });
  });

  it('o banco recusa um teste sem fim e uma assinatura sem vagas', async () => {
    const res = await confirm(await start('regras@exemplo.com'));
    const clinicId = res.body.session?.activeClinicId as string;
    const update = (set: string) =>
      admin.query(`UPDATE "Subscription" SET ${set} WHERE "clinicId" = $1`, [
        clinicId,
      ]);
    await expect(update('"trialEndsAt" = NULL')).rejects.toThrow('trial_dates');
    await expect(update('seats = 0')).rejects.toThrow('seats_positive');
  });
});
