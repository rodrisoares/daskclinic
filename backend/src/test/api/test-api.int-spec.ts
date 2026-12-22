import type { Client } from 'pg';
import type { ErrorResponseBody } from '../../common/errors/api-exception.filter';
import { testDatabaseUrl } from '../integration/test-database';
import { connectTestClient } from '../integration/test-pg';
import {
  DEFAULT_TEST_CORS_ORIGIN,
  type TestApi,
  buildTestApi,
  isPortInUse,
  startTestApi,
  testApiEnv,
  testApiPort,
} from './test-api';

const LIMIT = 40;

/**
 * A API como ela roda de verdade: o `main.ts` compilado, num processo à parte,
 * com pedidos pela rede e o banco de teste.
 */
describe('API de teste', () => {
  let admin: Client;
  let api: TestApi | undefined;

  const env = (extra: Record<string, string> = {}) => ({
    ...testApiEnv(testDatabaseUrl(), process.env),
    // O que o `.env` da máquina tiver não muda o resultado.
    NODE_ENV: 'test',
    LOG_LEVEL: 'info',
    TRUST_PROXY: 'false',
    RATE_LIMIT_PER_MINUTE: String(LIMIT),
    ...extra,
  });
  const clean = () =>
    admin.query('TRUNCATE "RateLimitHit", "CspViolation", "ErrorLog" CASCADE');
  const call = (path: string, init?: RequestInit) =>
    fetch(`${api?.url}${path}`, init);
  const count = async (sql: string) =>
    Number((await admin.query<{ n: string }>(sql)).rows[0].n);

  beforeAll(async () => {
    admin = await connectTestClient();
    buildTestApi();
  }, 120_000);

  afterAll(async () => {
    await admin.end();
  });

  describe('no ar', () => {
    beforeAll(async () => {
      await clean();
      api = await startTestApi(env());
    });

    afterAll(async () => {
      await api?.stop();
      await clean();
    });

    it('atende com o banco de teste, pelo papel sem superusuário', async () => {
      const res = await call('/api/health');

      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ status: 'ok' });
      expect(
        await count(`SELECT count(*) AS n FROM pg_stat_activity
          WHERE datname = 'daskclinic_test' AND pid <> pg_backend_pid()`),
      ).toBeGreaterThan(0);
    });

    it('responde os erros no formato comum, com os cabeçalhos', async () => {
      const res = await call('/api/nao-existe', {
        headers: { 'X-Request-Id': 'teste-pela-rede-1' },
      });

      expect(res.status).toBe(404);
      expect(res.headers.get('x-request-id')).toBe('teste-pela-rede-1');
      expect(res.headers.get('content-security-policy')).toContain(
        "default-src 'none'",
      );
      const body = (await res.json()) as ErrorResponseBody;
      expect(body).toMatchObject({
        statusCode: 404,
        error: { code: 'NOT_FOUND' },
        requestId: 'teste-pela-rede-1',
      });
    });

    it('grava o erro de tela, com o código que a pessoa vê', async () => {
      const send = (code: string) =>
        call('/api/client-errors', {
          method: 'POST',
          headers: {
            origin: DEFAULT_TEST_CORS_ORIGIN,
            'Content-Type': 'application/json',
            'X-Request-Id': code,
          },
          body: JSON.stringify({
            message: 'quebrou para ana@clinica.com',
            path: '/app/agenda',
            kind: 'screen',
          }),
        });

      expect((await send('K7M2-9QXA')).status).toBe(204);
      expect((await send('B3TR-W5HN')).status).toBe(204);
      const { rows } = await admin.query(
        `SELECT method, endpoint, "statusCode", message, count,
          "lastRequestId" FROM "ErrorLog"`,
      );
      expect(rows).toEqual([
        {
          method: 'FRONT',
          endpoint: '/app/agenda',
          statusCode: 0,
          message: 'quebrou para [email]',
          count: 2,
          lastRequestId: 'B3TR-W5HN',
        },
      ]);
    });

    it('recusa um corpo quebrado e segue no ar', async () => {
      const res = await call('/api/csp-report', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{"a":',
      });

      expect(res.status).toBe(400);
      expect((await call('/api/ping')).status).toBe(200);
    });

    it('libera só o front de teste no CORS', async () => {
      const allowed = async (origin: string) =>
        (await call('/api/ping', { headers: { origin } })).headers.get(
          'access-control-allow-origin',
        );

      expect(await allowed(DEFAULT_TEST_CORS_ORIGIN)).toBe(
        DEFAULT_TEST_CORS_ORIGIN,
      );
      expect(await allowed('http://localhost:5173')).toBeNull();
    });

    it('grava no banco de teste', async () => {
      const res = await call('/api/csp-report', {
        method: 'POST',
        headers: { 'content-type': 'application/csp-report' },
        body: JSON.stringify({
          'csp-report': {
            'document-uri': `${DEFAULT_TEST_CORS_ORIGIN}/agenda`,
            'effective-directive': 'img-src',
            'blocked-uri': 'https://x.com/a.png',
          },
        }),
      });

      expect(res.status).toBe(204);
      expect(await count('SELECT count(*) AS n FROM "CspViolation"')).toBe(1);
    });

    it('não sobe uma segunda por cima da primeira', async () => {
      await expect(startTestApi(env())).rejects.toThrow('já está ocupada');
    });

    it('limita as tentativas e, ao desligar, grava as recusas e solta a porta', async () => {
      const statuses = await Promise.all(
        Array.from(
          { length: LIMIT + 10 },
          async () => (await call('/api/nao-existe')).status,
        ),
      );
      expect(statuses).toContain(429);
      expect((await call('/api/health/live')).status).toBe(200);

      await api?.stop();

      expect(
        await count('SELECT coalesce(sum(count), 0) AS n FROM "RateLimitHit"'),
      ).toBe(statuses.filter((status) => status === 429).length);
      await expect(isPortInUse(testApiPort())).resolves.toBe(false);
    });
  });

  describe('subida recusada', () => {
    it('mostra todos os problemas do ambiente', async () => {
      const start = startTestApi(env({ LOG_LEVEL: 'alto', TZ: 'Asia/Tokyo' }));

      await expect(start).rejects.toThrow(/LOG_LEVEL inválida[^]*TZ precisa/);
    });

    it('não sobe com o superusuário, que passa por cima do RLS', async () => {
      const start = startTestApi(env({ DATABASE_URL: testDatabaseUrl() }));

      await expect(start).rejects.toThrow('A API não sobe sem o RLS');
    });

    it('não mostra a senha quando o banco recusa a conexão', async () => {
      const url = new URL(testDatabaseUrl());
      url.password = 'senha-errada-do-teste';
      url.port = '1';
      const error: unknown = await startTestApi(
        env({ DATABASE_URL: url.toString() }),
      ).catch((err: unknown) => err);

      const message = error instanceof Error ? error.message : '';
      expect(message).toContain('Sem conexão com o banco');
      expect(message).not.toContain('senha-errada-do-teste');
    });
  });
});
