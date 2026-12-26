import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Client } from 'pg';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { AppModule } from '../../app.module';
import { runAsClinic, runAsSystem } from '../../common/context/request-context';
import { backgroundDone } from '../../common/utils/in-background';
import { PrismaService } from '../../prisma/prisma.service';
import { type Answer, Browser, outcome } from '../../test/auth/browser';
import { testAppRoleUrl } from '../../test/integration/test-database';
import {
  connectTestClient,
  inRollback,
  sqlState,
} from '../../test/integration/test-pg';
import { totpCodeAt } from '../auth/two-factor/totp';
import { EMAIL_PROVIDER } from '../email/email.service';
import type { ServicesView, ServiceView } from './catalog-view';
import { INITIAL_CATEGORIES } from './initial-categories';

const PASSWORD = 'Senha-forte1';
const id = (n: number) => `0000000${n}-ffff-4000-8000-000000000000`;
const [CLINIC, OTHER, ANA, BIA, JULIA, PRICES] = [1, 2, 3, 4, 5, 6].map(id);

/** O catálogo no banco de teste, com o papel da API e o RLS. */
describe('serviços no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  const memberOfAna = randomUUID();
  let admin: Client;
  let app: NestFastifyApplication;
  let prisma: PrismaService;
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
  const list = async (browser: Browser) =>
    (await browser.get('/services')).body as unknown as ServicesView;
  const view = ({ body }: Answer) => body as unknown as ServiceView;
  const post = async (browser: Browser, changes: object = {}) =>
    browser.post('/services', {
      ...{ name: 'Limpeza de pele', kind: 'PROCEDURE' },
      categoryId: (await list(browser)).categories[0].id,
      ...{ durationMinutes: 60, priceCents: 18000, color: '#D6457A' },
      ...{ prepMinutes: 0, showOnline: false, showPriceOnline: true },
      ...{ isActive: true, ...changes },
    });
  const audits = () =>
    rows(
      `SELECT action, "clinicId", "actorKind", "actorUserId", changes
         FROM "AuditLog" WHERE action LIKE 'service.%' ORDER BY "createdAt"`,
    );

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
    prisma = app.get(PrismaService);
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
    for (const [clinicId, slug, userId, memberId] of [
      [CLINIC, 'modelo-srv', ANA, memberOfAna],
      [OTHER, 'outra-srv', BIA, randomUUID()],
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
      for (const { sortOrder, name } of INITIAL_CATEGORIES) {
        await admin.query(
          `INSERT INTO "ServiceCategory" (id, "clinicId", "sortOrder", name, "updatedAt") VALUES ($1, $2, $3, $4, now())`,
          [randomUUID(), clinicId, sortOrder, name],
        );
      }
    }
    ana = await enter(ANA, '203.0.113.81');
    bia = await enter(BIA, '203.0.113.82');
  });

  it('grava o serviço, o protocolo e a auditoria, cada clínica com os seus', async () => {
    const created = view(
      await post(ana, {
        ...{ waitStartMinutes: 25, waitDurationMinutes: 35 },
        ...{ preInstructions: 'Venha sem batom 💄', showOnline: true },
        protocolSteps: [{ text: 'Um' }, { text: 'Dois' }],
      }),
    );
    expect(created.protocol).toMatchObject({
      ...{ steps: [{ text: 'Um' }, { text: 'Dois' }] },
      updatedByName: 'Ana Lima',
    });
    const [one, two] = created.protocol?.steps ?? [];
    const path = `/services/${created.id}`;
    const changed = await ana.send('PUT', `${path}/protocol`, {
      steps: [{ ...two, text: 'Dois 💉' }, one],
    });
    expect(view(changed).protocol?.steps).toEqual([
      ...[{ id: two.id, text: 'Dois 💉' }, one],
    ]);
    expect((await ana.patch(path, { isActive: false })).body).toMatchObject({
      ...{ isActive: false, showOnline: false },
    });
    const emptied = await ana.send('PUT', `${path}/protocol`, { steps: [] });
    expect(view(emptied).protocol).toBeNull();
    expect(await audits()).toMatchObject([
      { action: 'service.created', clinicId: CLINIC, actorUserId: ANA },
      {
        action: 'service.protocol_changed',
        changes: {
          protocolSteps: { from: ['Um', 'Dois'], to: ['Dois 💉', 'Um'] },
        },
      },
      ...[{ action: 'service.deactivated' }],
      ...[{ action: 'service.protocol_changed' }],
    ]);

    // A outra clínica não vê nem muda.
    expect((await list(bia)).services).toEqual([]);
    expect(outcome(await bia.get(path))).toBe('404 NOT_FOUND');
    expect(outcome(await bia.patch(path, { name: 'X' }))).toBe('404 NOT_FOUND');
    const { categories } = await list(ana);
    expect(
      outcome(await post(bia, { categoryId: categories[0].id, name: 'X' })),
    ).toBe('400 VALIDATION_ERROR');
    expect(outcome(await post(bia))).toBe('200');
    const seen = (clinicId: string) =>
      runAsClinic(clinicId, async () => [
        await prisma.service.count(),
        await prisma.serviceCategory.count(),
      ]);
    expect([await seen(CLINIC), await seen(OTHER)]).toEqual([
      ...[
        [1, 5],
        [1, 5],
      ],
    ]);
    expect(await runAsSystem(() => prisma.service.count())).toBe(0);
  });

  it('o nome é único sem contar acentos, maiúsculas nem inativos', async () => {
    const made = view(await post(ana, { name: 'Depilação a laser' }));
    // O acento separado da letra é o mesmo nome.
    for (const name of ['DEPILACAO A LASER', 'Depilac\u0327a\u0303o a laser']) {
      const res = await post(ana, { name });
      expect(outcome(res)).toBe('409 NAME_TAKEN');
    }
    await ana.patch(`/services/${made.id}`, { isActive: false });
    const res = await post(ana, { name: 'depilação a laser' });
    expect(res.body.error?.details.fields).toEqual({
      name: [expect.stringContaining('serviço inativo')],
    });
  });

  it('o texto que o banco recusaria chega limpo', async () => {
    const res = await post(ana, {
      name: 'Peeling\0 \ud83d',
      protocolSteps: [{ text: 'Um\0 \udc84' }],
    });
    expect(view(res)).toMatchObject({
      ...{ name: 'Peeling', protocol: { steps: [{ text: 'Um' }] } },
    });
  });

  it('vários pedidos com o mesmo nome: só um fica com ele', async () => {
    const sent = await Promise.all(
      ['Peeling', 'peeling', 'PEELING'].map((name) => post(ana, { name })),
    );
    expect(sent.map(outcome).sort()).toEqual([
      ...['200', '409 NAME_TAKEN', '409 NAME_TAKEN'],
    ]);
    expect(await audits()).toHaveLength(1);
  });

  it('as categorias trocam de nome entre si, e não se repetem', async () => {
    const [facial, body, ...rest] = (await list(ana)).categories;
    const res = await ana.patch('/service-categories', {
      categories: [
        { id: facial.id, name: body.name },
        { id: body.id, name: facial.name },
      ],
    });
    expect((res.body as unknown as ServicesView).categories).toEqual([
      { id: facial.id, name: 'Corporal' },
      { id: body.id, name: 'Facial' },
      ...rest,
    ]);
    const repeated = await ana.patch('/service-categories', {
      categories: [{ id: body.id, name: 'injetaveis' }],
    });
    expect(outcome(repeated)).toBe('409 NAME_TAKEN');
    expect(await audits()).toHaveLength(1);
    // A outra clínica não mexe nas daqui.
    const theirs = await bia.patch('/service-categories', {
      categories: [{ id: body.id, name: 'X' }],
    });
    expect(outcome(theirs)).toBe('400 VALIDATION_ERROR');
  });

  it('o suporte vê, e só grava com as alterações liberadas', async () => {
    const { id: serviceId } = view(await post(ana));
    const julia = await enter(JULIA, '203.0.113.83');
    const setup = await julia.post('/auth/two-factor/setup', {});
    await julia.post('/auth/two-factor/enable', {
      code: totpCodeAt(setup.body.secret as string, Date.now()),
    });
    await julia.post(`/platform/clinics/${CLINIC}/support-access`, {
      ...{ memberId: memberOfAna, password: PASSWORD },
      reason: 'o catálogo não abre',
    });
    expect((await list(julia)).services).toHaveLength(1);
    const change = () =>
      julia.send('PUT', `/services/${serviceId}/protocol`, {
        steps: [{ text: 'Um' }],
      });
    expect((await change()).status).toBe(403);
    await julia.post('/support-access/unlock', { password: PASSWORD });
    // A clínica não enxerga a conta de quem é da plataforma.
    expect(view(await change()).protocol).toMatchObject({
      ...{ steps: [{ text: 'Um' }], updatedByName: null },
    });
    expect((await audits()).at(-1)).toMatchObject({
      ...{ actorKind: 'SUPPORT', actorUserId: JULIA },
    });
  });

  describe('o banco também confere', () => {
    const VALID = {
      ...{ id: id(9), clinicId: CLINIC, name: 'X', kind: 'PROCEDURE' },
      ...{ durationMinutes: 60, priceCents: 0, color: '#D6457A' },
      updatedAt: new Date(),
    };
    /** O código do erro ao gravar, ou "ok". Nada fica no banco. */
    const attempt = (changes: object) =>
      inRollback(admin, async () => {
        const [category] = await rows(
          `SELECT id FROM "ServiceCategory" WHERE "clinicId" = $1 LIMIT 1`,
          [CLINIC],
        );
        const row = { ...VALID, categoryId: category.id, ...changes };
        const columns = Object.keys(row);
        return admin
          .query(
            `INSERT INTO "Service" (${columns.map((c) => `"${c}"`).join()})
             VALUES (${columns.map((_, i) => `$${i + 1}`).join()})`,
            Object.values(row),
          )
          .then(
            () => 'ok',
            (err: unknown) => sqlState(err),
          );
      });
    const CHECK = '23514';
    const steps = (count: number) => ({
      protocolSteps: JSON.stringify(
        Array.from({ length: count }, () => ({ id: 'a', text: 'a' })),
      ),
      protocolUpdatedAt: new Date(),
    });

    const ACCEPTED: object[] = [
      ...[{}, { durationMinutes: 5 }, { durationMinutes: 720 }],
      ...[{ priceCents: 9_999_999 }, { prepMinutes: 240 }],
      ...[{ returnAfterDays: 1 }, { returnAfterDays: 730 }],
      ...[{ suggestedSessions: 1 }, { suggestedSessions: 100 }],
      ...[{ waitStartMinutes: 40, waitDurationMinutes: 20 }, steps(50)],
      { kind: 'CONSULTATION', consultationKind: 'OTHER', ...steps(1) },
      { isActive: false, deactivatedAt: new Date() },
    ];

    const REFUSED: object[] = [
      ...[{ durationMinutes: 4 }, { durationMinutes: 721 }, { name: ' ' }],
      ...[{ priceCents: -1 }, { priceCents: 10_000_000 }],
      ...[{ prepMinutes: -1 }, { prepMinutes: 241 }, { color: '#d6457a' }],
      ...[{ returnAfterDays: 0 }, { returnAfterDays: 731 }],
      ...[{ suggestedSessions: 0 }, { suggestedSessions: 101 }],
      ...[{ waitStartMinutes: 5 }, { waitDurationMinutes: 5 }],
      { waitStartMinutes: 40, waitDurationMinutes: 21 },
      ...[{ waitStartMinutes: 0, waitDurationMinutes: 5 }],
      ...[{ waitStartMinutes: 5, waitDurationMinutes: 0 }],
      ...[{ kind: 'CONSULTATION' }, { consultationKind: 'RETURN' }],
      ...[{ isActive: false }, { deactivatedAt: new Date() }],
      { isActive: false, deactivatedAt: new Date(), showOnline: true },
      ...[steps(0), steps(51), { ...steps(1), protocolUpdatedAt: null }],
      { ...steps(1), protocolSteps: '{}' },
    ];
    it('cada limite, dos dois lados', async () => {
      // O caso vai junto, para a falha dizer qual foi.
      for (const changes of ACCEPTED) {
        expect([changes, await attempt(changes)]).toEqual([changes, 'ok']);
      }
      for (const changes of REFUSED) {
        expect([changes, await attempt(changes)]).toEqual([changes, CHECK]);
      }
    });

    it('a categoria de outra clínica não serve', async () => {
      const [theirs] = await rows(
        `SELECT id FROM "ServiceCategory" WHERE "clinicId" = $1 LIMIT 1`,
        [OTHER],
      );
      expect(await attempt({ categoryId: theirs.id })).toBe('23503');
    });

    it('nem dois nomes iguais, nem uma sexta categoria', async () => {
      await post(ana, { name: 'Ácido' });
      expect(await attempt({ name: 'acido' })).toBe('23505');
      const sixth = admin.query(
        `INSERT INTO "ServiceCategory" (id, "clinicId", "sortOrder", name, "updatedAt") VALUES ($1, $2, 6, 'X', now())`,
        [id(9), CLINIC],
      );
      await expect(sixth).rejects.toMatchObject({ code: CHECK });
      const repeated = admin.query(
        `UPDATE "ServiceCategory" SET name = 'FACIAL' WHERE "clinicId" = $1 AND "sortOrder" = 2`,
        [CLINIC],
      );
      await expect(repeated).rejects.toMatchObject({ code: '23P01' });
    });
  });

  it('a migration dá as 5 categorias às clínicas que já existiam', async () => {
    const sql = readFileSync(
      resolve(
        __dirname,
        '../../prisma/migrations/20270101120000_services/migration.sql',
      ),
      'utf8',
    );
    const [insert] = /INSERT INTO "ServiceCategory"[^;]+;/.exec(sql) ?? [''];
    await inRollback(admin, async () => {
      await admin.query('DELETE FROM "ServiceCategory"');
      await admin.query(insert);
      for (const clinicId of [CLINIC, OTHER]) {
        expect(
          await rows(
            `SELECT "sortOrder", name FROM "ServiceCategory" WHERE "clinicId" = $1 ORDER BY 1`,
            [clinicId],
          ),
        ).toEqual(INITIAL_CATEGORIES);
      }
    });
  });
});
