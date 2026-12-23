import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { AppModule } from '../../app.module';
import { runAsClinic, runAsUser } from '../../common/context/request-context';
import { backgroundDone } from '../../common/utils/in-background';
import { PrismaService } from '../../prisma/prisma.service';
import { runSeed } from '../../seed/run-seed';
import {
  type ClinicKey,
  clinicId,
  EXAMPLE_PASSWORD,
} from '../../seed/parts/accounts';
import { Browser, outcome } from '../../test/auth/browser';
import {
  testAppRoleUrl,
  testDatabaseUrl,
} from '../../test/integration/test-database';
import { connectTestClient } from '../../test/integration/test-pg';
import { EMAIL_PROVIDER } from '../email/email.service';
import { TaskRunner } from '../tasks/task-runner';
import type { SubscriptionView } from './subscription.service';

/** Os exemplos de cada situação no banco de teste, com o papel da API. */
describe('situação da assinatura no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  let admin: Client;
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  const sent: string[] = [];

  const enter = async (email: string) => {
    const browser = new Browser(app);
    const res = await browser.login(`${email}@exemplo.com`, EXAMPLE_PASSWORD);
    expect(outcome(res)).toBe('200');
    return browser;
  };
  const planOf = async (key: ClinicKey) =>
    (
      await admin.query<Record<string, unknown>>(
        `SELECT status, seats FROM "Subscription" WHERE "clinicId" = $1`,
        [clinicId(key)],
      )
    ).rows[0];

  beforeAll(async () => {
    admin = await connectTestClient();
    process.env.DATABASE_URL = testAppRoleUrl();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EMAIL_PROVIDER)
      .useValue({
        name: 'teste',
        send: ({ to, subject }: { to: string; subject: string }) => {
          sent.push(`${to}: ${subject}`);
          return Promise.resolve(randomUUID());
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
    await backgroundDone();
    await admin.query(`TRUNCATE "CronExecution"`);
    await runSeed({ url: testDatabaseUrl(), env: {}, log: jest.fn() });
    sent.length = 0;
  });
  afterAll(async () => {
    await backgroundDone();
    await app.close();
    await admin.query(
      `TRUNCATE "User", "Clinic", "PriceTable", "LegalDocumentVersion", "EmailLog", "CronExecution" CASCADE`,
    );
    await admin.end();
    process.env.DATABASE_URL = originalUrl;
  });

  it.each([
    ['renata.dias', 'PAST_DUE'],
    ['sofia.martins', 'READ_ONLY'],
    ['helena.rocha', 'CANCELED'],
    ['vera.campos', 'BLOCKED'],
  ])('%s entra numa clínica em %s', async (email, situation) => {
    const { body } = await (await enter(email)).get('/auth/session');
    expect(body.clinics).toMatchObject([{ situation }]);
    expect(body.pending).toBe(
      situation === 'BLOCKED' ? 'CLINIC_BLOCKED' : null,
    );
  });

  it('em somente leitura, diminui e diz quem perde a agenda', async () => {
    const sofia = await enter('sofia.martins');
    const before = (await sofia.get('/subscription'))
      .body as unknown as SubscriptionView;
    expect(before.seatHolders).toHaveLength(2);
    const larissa = before.seatHolders.find(({ isMe }) => !isMe);
    const release = [{ kind: 'member', id: larissa?.id }];
    const answers = await Promise.all(
      [1, 2].map(() =>
        sofia.post('/subscription/seats', {
          ...{ seats: 1, currentSeats: 3, release },
        }),
      ),
    );
    // Dois cliques juntos: uma mudança só.
    expect(answers.map(outcome)).toEqual(['200', '200']);
    expect(await planOf('leitura')).toMatchObject({ seats: 1 });
    const changes = await runAsClinic(clinicId('leitura'), () =>
      prisma.seatChange.findMany({ where: { toSeats: 1 } }),
    );
    expect(changes).toHaveLength(1);
  });

  it('as tarefas travam e avisam, cada clínica por si', async () => {
    const day = 24 * 60 * 60_000;
    const seededAt = Date.now();
    const runner = app.get(TaskRunner);
    // A Jardins está a 3 dias do fim: no 4º dia, à tarde, já travou.
    await runner.runDue(new Date(seededAt + 4 * day));
    const statuses = await Promise.all(
      (['modelo', 'jardins', 'aurora', 'leitura'] as const).map(planOf),
    );
    expect(statuses.map(({ status }) => status)).toEqual([
      ...['ACTIVE', 'READ_ONLY', 'TRIAL', 'READ_ONLY'],
    ]);
    const { rows } = await admin.query<{ status: string }>(
      `SELECT DISTINCT status, error FROM "CronExecution"`,
    );
    expect(rows).toEqual([{ status: 'SUCCEEDED', error: null }]);
    // De novo no mesmo horário: nada sai duas vezes.
    const count = sent.length;
    await runner.runDue(new Date(seededAt + 4 * day));
    expect(sent).toHaveLength(count);
  });

  it('os avisos enviados são só da clínica, e as tarefas, só da plataforma', async () => {
    await admin.query(
      `INSERT INTO "SubscriptionNotice" (id, "clinicId", kind, reference) VALUES ('n1', $1, 'READ_ONLY', now())`,
      [clinicId('leitura')],
    );
    const notices = () => prisma.subscriptionNotice.count();
    expect(await runAsClinic(clinicId('leitura'), notices)).toBe(1);
    expect(await runAsClinic(clinicId('modelo'), notices)).toBe(0);
    expect(
      await runAsUser('00000000-0000-4000-8000-000000000001', () =>
        prisma.cronExecution.count(),
      ),
    ).toBe(0);
  });

  it('o banco recusa uma situação sem a data dela', async () => {
    for (const status of ['PAST_DUE', 'READ_ONLY', 'CANCELED']) {
      await expect(
        admin.query(
          `UPDATE "Subscription" SET status = $1::"SubscriptionStatus" WHERE "clinicId" = $2`,
          [status, clinicId('modelo')],
        ),
      ).rejects.toThrow(/Subscription_situation_dates/);
    }
    await expect(
      admin.query(`UPDATE "Clinic" SET "blockedAt" = now() WHERE id = $1`, [
        clinicId('modelo'),
      ]),
    ).rejects.toThrow(/Clinic_blocked/);
  });
});
