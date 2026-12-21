import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { Client } from 'pg';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { AppModule } from '../../app.module';
import { runAsClinic, runAsSystem } from '../../common/context/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { testAppRoleUrl } from '../../test/integration/test-database';
import { connectTestClient } from '../../test/integration/test-pg';
import { RateLimitHitsService } from './rate-limit-hits.service';

const CLINIC = '00000002-0000-4000-8000-000000000000';

/** As recusas e os avisos de CSP no banco de teste, com o papel dos testes. */
describe('segurança HTTP no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  let admin: Client;
  let app: NestFastifyApplication;
  let closed = false;

  const clean = () => admin.query('TRUNCATE "RateLimitHit", "CspViolation"');
  const rows = async (sql: string) =>
    (await admin.query<Record<string, unknown>>(sql)).rows;

  beforeEach(async () => {
    admin = await connectTestClient();
    await clean();
    process.env.DATABASE_URL = testAppRoleUrl();
    process.env.RATE_LIMIT_PER_MINUTE = '3';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false },
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    closed = false;
  });

  afterEach(async () => {
    if (!closed) await app.close();
    await clean();
    await admin.end();
    delete process.env.RATE_LIMIT_PER_MINUTE;
    process.env.DATABASE_URL = originalUrl;
  });

  it('o desligamento grava as recusas que estavam na memória', async () => {
    for (let i = 0; i < 5; i += 1) {
      await app.inject({ method: 'GET', url: '/api/nao-existe' });
    }
    expect(await rows('SELECT * FROM "RateLimitHit"')).toEqual([]);

    await app.close();
    closed = true;

    expect(
      await rows(`SELECT rule, method, route, subject, count,
        hour = date_trunc('hour', "lastSeenAt") AS "sameHour",
        abs(extract(epoch FROM "lastSeenAt" - (now() AT TIME ZONE 'UTC'))) < 60
          AS "utc" FROM "RateLimitHit"`),
    ).toEqual([
      {
        rule: 'geral',
        method: 'GET',
        route: '(rota desconhecida)',
        subject: 'ip:127.0.0.1',
        count: 2,
        sameHour: true,
        utc: true,
      },
    ]);
  });

  it('gravações seguidas somam na mesma linha', async () => {
    const hits = app.get(RateLimitHitsService);
    const refusal = {
      rule: 'x',
      method: 'POST',
      route: '/api/x',
      subject: 'ip:1',
    };
    const late = new Date('2026-12-21T14:50:00.000Z');
    hits.note(refusal, late);
    hits.note({ ...refusal, subject: 'ip:2' }, late);
    await hits.flush();
    // Chega depois, mas é mais antiga: a última vez não volta no tempo.
    hits.note(refusal, new Date('2026-12-21T14:10:00.000Z'));
    await hits.flush();

    expect(
      await rows(`SELECT subject, count, "lastSeenAt"::text AS last
        FROM "RateLimitHit" ORDER BY subject`),
    ).toEqual([
      { subject: 'ip:1', count: 2, last: '2026-12-21 14:50:00' },
      { subject: 'ip:2', count: 1, last: '2026-12-21 14:50:00' },
    ]);
  });

  it('o aviso de CSP é agrupado, e só a plataforma o lê', async () => {
    const send = (blocked: string) =>
      app.inject({
        method: 'POST',
        url: '/api/csp-report',
        headers: { 'content-type': 'application/csp-report' },
        payload: JSON.stringify({
          'csp-report': {
            'document-uri': 'http://localhost:5173/agenda?busca=ana',
            'effective-directive': 'img-src',
            'blocked-uri': blocked,
          },
        }),
      });

    await send('https://x.com/a.png?t=1');
    await send('https://x.com/a.png?t=2');
    await send('inline');

    expect(
      await rows(`SELECT "documentUri", "blockedUri", count
        FROM "CspViolation" ORDER BY count DESC`),
    ).toEqual([
      {
        documentUri: 'http://localhost:5173/agenda',
        blockedUri: 'https://x.com/a.png',
        count: 2,
      },
      {
        documentUri: 'http://localhost:5173/agenda',
        blockedUri: 'inline',
        count: 1,
      },
    ]);
    const prisma = app.get(PrismaService);
    await expect(runAsSystem(() => prisma.cspViolation.count())).resolves.toBe(
      2,
    );
    await expect(
      runAsClinic(CLINIC, () => prisma.cspViolation.count()),
    ).resolves.toBe(0);
  });
});
