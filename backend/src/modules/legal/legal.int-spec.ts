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
import { EMAIL_PROVIDER } from '../email/email.service';

const PASSWORD = 'Senha-forte1';
const id = (n: number) => `0000000${n}-cccc-4000-8000-000000000000`;
const [ANA, FER, MODELO, OUTRA, TERMS, CONTRACT] = [1, 2, 3, 4, 5, 6].map(id);

/** Os aceites no banco de teste, com o papel da API. */
describe('documentos no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  let admin: Client;
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let browser: Browser;

  const clean = async () => {
    await backgroundDone();
    await admin.query(
      `TRUNCATE "User", "Session", "Clinic", "ClinicMember",
                "LegalDocumentVersion", "LegalAcceptance", "EmailLog" CASCADE`,
    );
  };
  const accept = (versionId: string) =>
    browser.post('/legal/acceptances', { versionId });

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

  beforeEach(async () => {
    await clean();
    browser = new Browser(app);
    const hash = hashSync(PASSWORD, 4);
    for (const [userId, name] of [
      [ANA, 'ana'],
      [FER, 'fernanda'],
    ]) {
      await admin.query(
        `INSERT INTO "User" (id, name, email, "passwordHash", "updatedAt")
         VALUES ($1, $2::text, $2::text || '@exemplo.com', $3, now())`,
        [userId, name, hash],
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
      await admin.query(
        `INSERT INTO "ClinicMember" (id, "clinicId", "userId", role, "isHolder", "updatedAt")
         VALUES (gen_random_uuid(), $1, $2, 'OWNER', true, now())`,
        [clinicId, ANA],
      );
    }
    for (const [versionId, kind] of [
      [TERMS, 'TERMS_OF_USE'],
      [CONTRACT, 'DATA_PROCESSING_AGREEMENT'],
    ]) {
      await admin.query(
        `INSERT INTO "LegalDocumentVersion" (id, kind, version, body, "changeSummary", "isProvisional", "effectiveAt")
         VALUES ($1, $2::"LegalDocumentKind", 1, '## A', 'Primeira versão.', true, '2026-09-01T03:00:00')`,
        [versionId, kind],
      );
    }
  });

  afterAll(async () => {
    await app.close();
    await clean();
    await admin.end();
    process.env.DATABASE_URL = originalUrl;
  });

  it('aceita nas duas clínicas, com um registro só por clique repetido', async () => {
    await browser.login('ana@exemplo.com', PASSWORD);
    const open = async (clinicId: string) =>
      (await browser.post('/auth/clinic', { clinicId })).body.pending;
    expect(await open(MODELO)).toBe('ACCEPT_LEGAL');
    const twice = await Promise.all([accept(TERMS), accept(TERMS)]);
    expect(twice.map(outcome)).toEqual(['204', '204']);
    expect(outcome(await accept(CONTRACT))).toBe('204');
    expect((await browser.get('/auth/session')).body.pending).toBeNull();

    // Os Termos já valem aqui, aceitos na outra clínica.
    expect(await open(OUTRA)).toBe('ACCEPT_LEGAL');
    expect(outcome(await accept(CONTRACT))).toBe('204');
    expect((await browser.get('/auth/session')).body.pending).toBeNull();

    const { rows } = await admin.query<{ line: string }>(
      `SELECT "clinicId" || ' ' || (details->>'document') AS line FROM "AuditLog"
        WHERE action = 'legal.accepted' ORDER BY "createdAt"`,
    );
    expect(rows.map(({ line }) => line)).toEqual([
      `${MODELO} TERMS_OF_USE`,
      `${MODELO} DATA_PROCESSING_AGREEMENT`,
      `${OUTRA} DATA_PROCESSING_AGREEMENT`,
    ]);
  });

  it('uma versão que começa com a página aberta só pede o aceite ao reabrir', async () => {
    await browser.login('ana@exemplo.com', PASSWORD);
    await browser.post('/auth/clinic', { clinicId: MODELO });
    await accept(TERMS);
    await accept(CONTRACT);
    await admin.query(
      `INSERT INTO "LegalDocumentVersion" (id, kind, version, body, "changeSummary", "effectiveAt")
       VALUES (gen_random_uuid(), 'TERMS_OF_USE', 2, '## B', 'Mudou.', clock_timestamp() AT TIME ZONE 'UTC')`,
    );
    expect((await browser.get('/auth/session')).body.pending).toBeNull();
    expect((await browser.get('/auth/session?opening=1')).body.pending).toBe(
      'ACCEPT_LEGAL',
    );
  });

  it('a página pública devolve só o texto em vigor, e nada de quem o gravou', async () => {
    const { body } = await new Browser(app).get(
      '/legal/documents/terms-of-use',
    );
    expect(body).toEqual({
      kind: 'TERMS_OF_USE',
      version: 1,
      effectiveAt: '2026-09-01T03:00:00.000Z',
      body: '## A',
      isProvisional: true,
    });
  });

  it('o banco só deixa a clínica gravar o próprio aceite, e nunca o texto', async () => {
    const data = { versionId: TERMS, userId: ANA, clinicId: MODELO };
    await runAsClinic(MODELO, () => prisma.legalAcceptance.create({ data }));
    await expect(
      runAsClinic(OUTRA, () =>
        prisma.legalAcceptance.create({ data: { ...data, userId: FER } }),
      ),
    ).rejects.toThrow();
    const count = () => prisma.legalAcceptance.count();
    expect(await runAsClinic(OUTRA, count)).toBe(0);
    expect(await runAsUser(ANA, count)).toBe(0);
    expect(await runAsSystem(count)).toBe(1);

    const change = () =>
      prisma.legalDocumentVersion.updateMany({ data: { body: 'x' } });
    expect((await runAsClinic(MODELO, change)).count).toBe(0);
    expect((await runAsUser(ANA, change)).count).toBe(0);
  });
});
