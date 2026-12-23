import { Controller, Get } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { configureApp, createFastifyAdapter } from '../../app.factory';

@Controller('exemplo')
class ExampleController {
  @Get()
  read() {
    return { ok: true };
  }
}

describe('cabeçalhos de segurança e CORS', () => {
  const saved = { ...process.env };
  let app: NestFastifyApplication;

  async function start(env: Record<string, string> = {}) {
    Object.assign(process.env, env);
    const moduleRef = await Test.createTestingModule({
      controllers: [ExampleController],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false },
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  }

  afterEach(async () => {
    await app.close();
    for (const key of ['NODE_ENV', 'CORS_ORIGIN', 'TRUST_PROXY']) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  const get = (url: string, origin?: string) =>
    app.inject({ method: 'GET', url, headers: origin ? { origin } : {} });
  const preflight = (origin: string) =>
    app.inject({
      method: 'OPTIONS',
      url: '/api/exemplo',
      headers: {
        origin,
        'access-control-request-method': 'PATCH',
        'access-control-request-headers': 'content-type',
      },
    });

  it.each(['/api/exemplo', '/api/nao-existe'])(
    'vão em toda resposta, até no erro: %s',
    async (url) => {
      await start();

      const { headers } = await get(url);

      expect(headers).toMatchObject({
        'content-security-policy':
          "default-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'",
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'DENY',
        'referrer-policy': 'no-referrer',
        'cross-origin-resource-policy': 'same-site',
      });
      expect(headers).not.toHaveProperty('x-powered-by');
      expect(headers).not.toHaveProperty('strict-transport-security');
    },
  );

  it('em produção, pedem HTTPS por um ano', async () => {
    await start({
      NODE_ENV: 'production',
      CORS_ORIGIN: 'https://app.exemplo.com.br',
      TRUST_PROXY: 'false',
    });

    expect(
      (await get('/api/exemplo')).headers['strict-transport-security'],
    ).toBe('max-age=31536000; includeSubDomains');
  });

  it('o front da lista é liberado, com cookie, e lê o ID e a espera', async () => {
    await start({
      CORS_ORIGIN: 'http://localhost:5183,http://localhost:5173',
    });

    const { headers } = await get('/api/exemplo', 'http://localhost:5183');

    expect(headers).toMatchObject({
      'access-control-allow-origin': 'http://localhost:5183',
      'access-control-allow-credentials': 'true',
      'access-control-expose-headers': 'x-request-id, retry-after',
    });
    expect(headers.vary).toContain('Origin');
  });

  it('o preflight do front libera os métodos da API', async () => {
    await start();

    const res = await preflight('http://localhost:5173');

    expect(res.statusCode).toBe(204);
    expect(res.headers).toMatchObject({
      'access-control-allow-origin': 'http://localhost:5173',
      'access-control-allow-methods': 'GET, HEAD, POST, PUT, PATCH, DELETE',
      'access-control-allow-headers':
        'Content-Type, X-Request-Id, X-CSRF-Token, X-Idle',
      'access-control-max-age': '600',
    });
  });

  it.each([
    'https://malicioso.com',
    'http://localhost:5173.malicioso.com',
    'http://localhost:51730',
    'https://localhost:5173',
    'null',
  ])(
    'a origem de fora fica sem a liberação, e não vira erro 500: %s',
    async (origin) => {
      await start();

      const res = await get('/api/exemplo', origin);
      const options = await preflight(origin);

      expect(res.statusCode).toBe(200);
      expect(options.statusCode).toBeLessThan(500);
      for (const { headers } of [res, options]) {
        expect(headers).not.toHaveProperty('access-control-allow-origin');
      }
    },
  );

  it.each(['/api/prices', '/api/prices?x=1'])(
    'os preços abrem a qualquer site, sem cookie e só para ler: %s',
    async (url) => {
      await start();

      const res = await get(url, 'https://site-de-vendas.exemplo');
      const options = await app.inject({
        method: 'OPTIONS',
        url,
        headers: {
          origin: 'https://site-de-vendas.exemplo',
          'access-control-request-method': 'POST',
        },
      });

      for (const { headers } of [res, options]) {
        expect(headers['access-control-allow-origin']).toBe('*');
        expect(headers).not.toHaveProperty('access-control-allow-credentials');
      }
      expect(options.headers['access-control-allow-methods']).toBe('GET, HEAD');
    },
  );

  it.each([
    '/api/prices/outra',
    '/api/pricesx',
    '/api/exemplo?u=/api/prices',
    '/api/auth/signup',
  ])('as outras rotas continuam fechadas: %s', async (url) => {
    await start();

    const { headers } = await get(url, 'https://site-de-vendas.exemplo');

    expect(headers).not.toHaveProperty('access-control-allow-origin');
  });

  it('sem o cabeçalho Origin (curl, monitor), responde normalmente', async () => {
    await start();

    expect((await get('/api/exemplo')).statusCode).toBe(200);
  });
});
