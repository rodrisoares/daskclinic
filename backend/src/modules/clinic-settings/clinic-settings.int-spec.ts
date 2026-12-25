import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Client } from 'pg';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { AppModule } from '../../app.module';
import { runAsClinic, runAsSystem } from '../../common/context/request-context';
import { backgroundDone } from '../../common/utils/in-background';
import { PrismaService } from '../../prisma/prisma.service';
import { type Answer, Browser, outcome } from '../../test/auth/browser';
import { exif, jpeg, png } from '../../test/images';
import { testAppRoleUrl } from '../../test/integration/test-database';
import { connectTestClient } from '../../test/integration/test-pg';
import { totpCodeAt } from '../auth/two-factor/totp';
import { EMAIL_PROVIDER } from '../email/email.service';
import type { ClinicHoursView } from './hours.service';

const PASSWORD = 'Senha-forte1';
const id = (n: number) => `0000000${n}-eeee-4000-8000-000000000000`;
const [CLINIC, OTHER, ANA, FERNANDA, BIA, JULIA, PRICES] = [
  ...[1, 2, 3, 4, 5, 6, 7].map(id),
];

/** As configurações no banco de teste, com o papel da API e o RLS. */
describe('configurações da clínica no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  const originalDir = process.env.UPLOADS_DIR;
  const members = new Map<string, string>();
  let uploads: string;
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
  const save = (browser: Browser, body: object) =>
    browser.patch('/clinic-settings/profile', body);
  const hours = ({ body }: Answer) => body as unknown as ClinicHoursView;
  const files = async (folder: string) =>
    (await readdir(uploads, { recursive: true, withFileTypes: true }))
      .filter((item) => item.isFile() && item.parentPath.includes(folder))
      .map(({ name }) => name);
  const audits = () =>
    rows(
      `SELECT action, "clinicId", "actorKind", "actorUserId", changes
         FROM "AuditLog" WHERE action LIKE 'clinic.%' ORDER BY "createdAt"`,
    );

  beforeAll(async () => {
    admin = await connectTestClient();
    uploads = await mkdtemp(join(tmpdir(), 'daskclinic-int-'));
    process.env.UPLOADS_DIR = uploads;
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
    if (originalDir === undefined) delete process.env.UPLOADS_DIR;
    else process.env.UPLOADS_DIR = originalDir;
    await rm(uploads, { recursive: true, force: true });
  });
  beforeEach(async () => {
    await clean();
    const passwordHash = await hash(PASSWORD, 4);
    for (const [userId, name, role] of [
      [ANA, 'Ana Lima', null],
      [FERNANDA, 'Fernanda Lopes', null],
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
    for (const [clinicId, slug] of [
      [CLINIC, 'modelo-cfg'],
      [OTHER, 'outra-cfg'],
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
        `INSERT INTO "ClinicSettings" ("clinicId", "updatedAt") VALUES ($1, now())`,
        [clinicId],
      );
    }
    for (const [clinicId, userId, role, isHolder] of [
      [CLINIC, ANA, 'OWNER', true],
      [CLINIC, FERNANDA, 'RECEPTION', false],
      [OTHER, BIA, 'OWNER', true],
    ] as const) {
      const memberId = randomUUID();
      members.set(userId, memberId);
      await admin.query(
        `INSERT INTO "ClinicMember" (id, "clinicId", "userId", role, "isHolder", "updatedAt") VALUES ($1, $2, $3, $4::"ClinicRole", $5, now())`,
        [memberId, clinicId, userId, role, isHolder],
      );
    }
    ana = await enter(ANA, '203.0.113.71');
    bia = await enter(BIA, '203.0.113.72');
  });

  it('grava os dados, o nome no link e a auditoria numa transação', async () => {
    const res = await save(ana, {
      ...{ documentType: 'CNPJ', document: '12ABC34501DE35' },
      ...{ slug: 'modelo-novo', city: 'São Paulo', state: 'SP' },
    });
    expect(res.body).toMatchObject({
      ...{ slug: 'modelo-novo', slugChange: { left: 2, nextAt: null } },
      document: '12ABC34501DE35',
    });
    expect(await audits()).toMatchObject([
      {
        ...{ action: 'clinic.profile_changed', clinicId: CLINIC },
        ...{ actorKind: 'USER', actorUserId: ANA },
        changes: { slug: { from: 'modelo-cfg', to: 'modelo-novo' } },
      },
    ]);
    expect(
      await rows(`SELECT * FROM "PlatformAuditLog"
                        WHERE action LIKE 'clinic.%'`),
    ).toEqual([]);
    // O nome largado é só dela por 90 dias.
    const check = async (browser: Browser) =>
      (await browser.get('/clinic-settings/slug-check?slug=modelo-cfg')).body
        .status;
    expect([await check(ana), await check(bia)]).toEqual(['FREE', 'TAKEN']);
    expect(outcome(await save(bia, { slug: 'modelo-cfg' }))).toBe(
      '409 SLUG_TAKEN',
    );
    expect(await rows(`SELECT slug FROM "Clinic" ORDER BY slug`)).toEqual([
      ...[{ slug: 'modelo-novo' }, { slug: 'outra-cfg' }],
    ]);
  });

  it('duas clínicas atrás do mesmo nome: só uma fica com ele', async () => {
    const outcomes = (
      await Promise.all([ana, bia].map((b) => save(b, { slug: 'disputado' })))
    ).map(outcome);
    expect(outcomes.sort()).toEqual(['200', '409 SLUG_TAKEN']);
    expect(await rows(`SELECT id FROM "ClinicSlugChange"`)).toHaveLength(1);
  });

  it('quatro trocas juntas não passam de três', async () => {
    const outcomes = (
      await Promise.all([1, 2, 3, 4].map((n) => save(ana, { slug: `n-${n}` })))
    ).map(outcome);
    expect(outcomes.sort()).toEqual([
      ...['200', '200', '200', '409 SLUG_CHANGE_LIMIT'],
    ]);
  });

  it('envios juntos deixam um logo só, no banco, no disco e na conta do espaço', async () => {
    const sizes = [100, 200, 300];
    const sent = await Promise.all(
      sizes.map((size) => ana.upload('/clinic-settings/logo', png(size))),
    );
    expect(sent.map(outcome)).toEqual(['200', '200', '200']);
    const stored = await rows(`SELECT id, "sizeBytes" FROM "StoredFile"`);
    expect(stored).toHaveLength(1);
    expect(await files(CLINIC)).toEqual([`${String(stored[0].id)}.png`]);
    expect(
      await rows(
        `SELECT "logoFileId", "storageUsedBytes"::int AS used FROM "Clinic" WHERE id = $1`,
        [CLINIC],
      ),
    ).toEqual([{ logoFileId: stored[0].id, used: stored[0].sizeBytes }]);
    // Cada clínica só mostra o dela.
    expect(outcome(await bia.get('/clinic-settings/logo'))).toBe(
      '404 NOT_FOUND',
    );
    expect(outcome(await ana.del('/clinic-settings/logo'))).toBe('200');
    expect(await rows(`SELECT id FROM "StoredFile"`)).toEqual([]);
    expect(await files(CLINIC)).toEqual([]);
  });

  it('grava horários, feriados e recessos, cada clínica com os seus', async () => {
    const before = hours(await ana.get('/clinic-settings/hours'));
    const [holiday] = before.nationalHolidays;
    const nextYear = Number(before.today.slice(0, 4)) + 1;
    const res = await ana.patch('/clinic-settings/hours', {
      week: [
        {
          weekday: 6,
          periods: [
            { opensAt: '13:00', closesAt: '17:00' },
            { opensAt: '08:00', closesAt: '12:00' },
          ],
        },
      ],
      nationalHolidays: [{ id: holiday.id, isClosed: false }],
      addLocalHolidays: [
        { date: `${nextYear}-01-25`, name: 'Aniversário', scope: 'MUNICIPAL' },
      ],
      addRecesses: [
        {
          ...{ startDate: before.today, endDate: `${nextYear}-01-05` },
          name: '',
        },
      ],
    });
    expect(outcome(res)).toBe('200');
    const after = hours(res);
    expect(after.week[5].periods).toEqual([
      { opensAt: '08:00', closesAt: '12:00' },
      { opensAt: '13:00', closesAt: '17:00' },
    ]);
    expect(after.nationalHolidays[0]).toEqual({ ...holiday, isClosed: false });
    expect(after.localHolidays).toMatchObject([
      { date: `${nextYear}-01-25`, scope: 'MUNICIPAL' },
    ]);
    expect(after.recesses).toMatchObject([
      { startDate: before.today, name: 'Recesso' },
    ]);
    // Outro recesso nos mesmos dias é recusado.
    expect(
      outcome(
        await ana.patch('/clinic-settings/hours', {
          addRecesses: [
            {
              ...{ startDate: before.today, endDate: before.today },
              name: 'Outro',
            },
          ],
        }),
      ),
    ).toBe('409 DATE_TAKEN');
    // A outra clínica não vê nem tira o que é desta.
    const theirs = hours(
      await bia.patch('/clinic-settings/hours', {
        removeClosureIds: [after.recesses[0].id],
      }),
    );
    expect(theirs).toEqual(before);
    expect(hours(await ana.get('/clinic-settings/hours'))).toEqual(after);
    expect(await audits()).toHaveLength(1);
  });

  it('o banco esconde as linhas de uma clínica das outras', async () => {
    await save(ana, { slug: 'modelo-novo' });
    await ana.upload('/clinic-settings/logo', png());
    await admin.query(
      `INSERT INTO "BusinessHours" (id, "clinicId", weekday, "opensAt", "closesAt") VALUES ($1, $2, 1, '08:00', '18:00')`,
      [randomUUID(), CLINIC],
    );
    const seen = (clinicId: string) =>
      runAsClinic(clinicId, async () => [
        await prisma.clinicSlugChange.count(),
        await prisma.storedFile.count(),
        await prisma.businessHours.count(),
        await prisma.clinicSettings.count(),
      ]);
    expect(await seen(CLINIC)).toEqual([1, 1, 1, 1]);
    expect(await seen(OTHER)).toEqual([0, 0, 0, 1]);
    // O sistema só vê as trocas, que ele precisa conferir.
    expect(await runAsSystem(() => prisma.clinicSlugChange.count())).toBe(1);
    // Os feriados nacionais são lidos por todos e não mudam pela clínica.
    await expect(
      runAsClinic(CLINIC, () =>
        prisma.nationalHoliday.create({
          data: { date: new Date('2040-01-01'), name: 'Inventado' },
        }),
      ),
    ).rejects.toThrow();
  });

  it('a foto só aparece para quem enxerga a pessoa, e sai sem os metadados', async () => {
    const res = await ana.upload('/account/photo', jpeg(exif(6)), 'image/jpeg');
    expect(outcome(res)).toBe('200');
    const fernanda = await enter(FERNANDA, '203.0.113.73');
    const shown = await fernanda.get(`/people/${ANA}/photo`);
    expect(shown.status).toBe(200);
    expect(shown.bytes.includes('GPS-SECRETO')).toBe(false);
    expect(outcome(await bia.get(`/people/${ANA}/photo`))).toBe(
      '404 NOT_FOUND',
    );
    // A foto não ocupa o espaço da clínica.
    expect(
      await rows(
        `SELECT DISTINCT "storageUsedBytes"::int AS used FROM "Clinic"`,
      ),
    ).toEqual([{ used: 0 }]);
    expect(outcome(await ana.del('/account/photo'))).toBe('200');
    expect(await files(ANA)).toEqual([]);
  });

  it('o suporte vê, e só grava com as alterações liberadas', async () => {
    const julia = await enter(JULIA, '203.0.113.74');
    const setup = await julia.post('/auth/two-factor/setup', {});
    await julia.post('/auth/two-factor/enable', {
      code: totpCodeAt(setup.body.secret as string, Date.now()),
    });
    await julia.post(`/platform/clinics/${CLINIC}/support-access`, {
      ...{ memberId: members.get(ANA), password: PASSWORD },
      reason: 'o logo não abre',
    });
    expect(outcome(await julia.get('/clinic-settings/profile'))).toBe('200');
    const change = () => save(julia, { city: 'Bauru' });
    expect((await change()).status).toBe(403);
    await julia.post('/support-access/unlock', { password: PASSWORD });
    expect(outcome(await change())).toBe('200');
    expect(outcome(await julia.upload('/clinic-settings/logo', png()))).toBe(
      '200',
    );
    // A foto é da conta da pessoa: nem com as alterações liberadas.
    expect((await julia.upload('/account/photo', png())).status).toBe(403);
    expect(await audits()).toMatchObject([
      { actorKind: 'SUPPORT', actorUserId: JULIA },
      { actorKind: 'SUPPORT', actorUserId: JULIA },
    ]);
    expect(await rows(`SELECT "uploadedById" FROM "StoredFile"`)).toEqual([
      { uploadedById: JULIA },
    ]);
  });
});
