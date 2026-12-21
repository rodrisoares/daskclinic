import {
  Body,
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  Global,
  Module,
  Param,
  Post,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { FastifyRequest } from 'fastify';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { setRequestIdentity } from '../../common/context/request-context';
import type { ErrorResponseBody } from '../../common/errors/api-exception.filter';
import { PrismaService } from '../../prisma/prisma.service';
import { generalRule } from './general-rate-limit';
import { RateLimit } from './rate-limit.guard';
import { RateLimitHitsService } from './rate-limit-hits.service';
import { RateLimitModule } from './rate-limit.module';
import { type RateLimitRule, RateLimitService } from './rate-limit.service';

const USER = '00000001-0000-4000-8000-000000000000';
const OTHER_USER = '00000002-0000-4000-8000-000000000000';
const emailOf = (request: FastifyRequest) =>
  (request.body as { email?: string } | undefined)?.email;

@Controller()
class RoutesController {
  @Get('livre/:id')
  free(@Param('id') id: string) {
    return { id };
  }

  @Post('entrar')
  @RateLimit({ name: 'entrar', limit: 2, windowSeconds: 60, extra: emailOf })
  login(@Body() body: { email: string }) {
    return { email: body.email };
  }

  @Get('health/live')
  live() {
    return { ok: true };
  }

  @Get('pessoa')
  @RateLimit({ name: 'pessoa', limit: 1, windowSeconds: 60, by: 'user' })
  person() {
    return { ok: true };
  }
}

/** O guard de login de mentira: roda antes do guard do limite. */
class FakeLoginGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { headers } = context.switchToHttp().getRequest<FastifyRequest>();
    const userId = headers['x-pessoa'];
    if (typeof userId === 'string') setRequestIdentity({ userId });
    return true;
  }
}

@Global()
@Module({
  providers: [
    { provide: APP_GUARD, useClass: FakeLoginGuard },
    {
      provide: PrismaService,
      useValue: { $executeRaw: () => Promise.resolve(1) },
    },
  ],
  exports: [PrismaService],
})
class FakePrismaModule {}

describe('limite de tentativas nas rotas', () => {
  let app: NestFastifyApplication;
  let note: jest.SpiedFunction<RateLimitHitsService['note']>;

  async function start(env: Record<string, string>) {
    Object.assign(process.env, env);
    const moduleRef = await Test.createTestingModule({
      imports: [FakePrismaModule, RateLimitModule],
      controllers: [RoutesController],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false },
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  }

  beforeEach(() => {
    note = jest.spyOn(RateLimitHitsService.prototype, 'note');
  });

  afterEach(async () => {
    await app.close();
    delete process.env.RATE_LIMIT_PER_MINUTE;
    delete process.env.TRUST_PROXY;
    jest.restoreAllMocks();
  });

  const get = (url: string, headers: Record<string, string> = {}) =>
    app.inject({ method: 'GET', url, headers });
  const login = (email: string, remoteAddress = '203.0.113.7') =>
    app.inject({
      method: 'POST',
      url: '/api/entrar',
      payload: { email },
      remoteAddress,
    });

  it('o limite geral soma todas as rotas do IP, até as que não existem', async () => {
    await start({ RATE_LIMIT_PER_MINUTE: '3' });

    expect((await get('/api/livre/1')).statusCode).toBe(200);
    expect((await get('/api/livre/2')).statusCode).toBe(200);
    expect((await get('/api/nao-existe')).statusCode).toBe(404);
    const refused = await get('/api/livre/3');
    const unknown = await get('/api/inventado');

    expect(refused.statusCode).toBe(429);
    expect(unknown.statusCode).toBe(429);
    expect(note.mock.calls.map(([hit]) => hit)).toEqual([
      {
        rule: 'geral',
        method: 'GET',
        route: '/api/livre/:id',
        subject: 'ip:127.0.0.1',
      },
      {
        rule: 'geral',
        method: 'GET',
        route: '(rota desconhecida)',
        subject: 'ip:127.0.0.1',
      },
    ]);
  });

  it('o 429 sai no formato comum, com a espera, o CORS e os cabeçalhos de segurança', async () => {
    await start({ RATE_LIMIT_PER_MINUTE: '1' });
    await get('/api/livre/1');

    const res = await get('/api/livre/1?nome=ana', {
      origin: 'http://localhost:5173',
    });

    const body = res.json<ErrorResponseBody>();
    const { retryInSeconds } = body.error.details as { retryInSeconds: number };
    expect(body).toMatchObject({
      error: {
        code: 'RATE_LIMITED',
        message: 'Muitas tentativas em pouco tempo. Aguarde e tente de novo.',
      },
      statusCode: 429,
      path: '/api/livre/1',
      requestId: res.headers['x-request-id'],
    });
    expect(retryInSeconds).toBeGreaterThan(0);
    expect(retryInSeconds).toBeLessThanOrEqual(60);
    expect(res.headers['retry-after']).toBe(String(retryInSeconds));
    expect(res.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
    expect(res.headers['content-security-policy']).toContain(
      "default-src 'none'",
    );
  });

  it('a saúde fica fora do limite', async () => {
    await start({ RATE_LIMIT_PER_MINUTE: '1' });

    for (let i = 0; i < 5; i += 1) {
      expect((await get('/api/health/live')).statusCode).toBe(200);
    }
    expect((await get('/api/livre/1')).statusCode).toBe(200);
  });

  it('o preflight não conta', async () => {
    await start({ RATE_LIMIT_PER_MINUTE: '1' });
    for (let i = 0; i < 3; i += 1) {
      const res = await app.inject({
        method: 'OPTIONS',
        url: '/api/entrar',
        headers: {
          origin: 'http://localhost:5173',
          'access-control-request-method': 'POST',
        },
      });
      expect(res.statusCode).toBe(204);
    }

    expect((await get('/api/livre/1')).statusCode).toBe(200);
  });

  it('sem proxy confiável, o X-Forwarded-For não muda o IP', async () => {
    await start({ RATE_LIMIT_PER_MINUTE: '1' });

    await get('/api/livre/1', { 'x-forwarded-for': '198.51.100.1' });
    const res = await get('/api/livre/1', {
      'x-forwarded-for': '198.51.100.2',
    });

    expect(res.statusCode).toBe(429);
  });

  it('com o proxy confiável, cada pessoa atrás dele tem a sua conta', async () => {
    await start({ RATE_LIMIT_PER_MINUTE: '1', TRUST_PROXY: '127.0.0.1' });
    const from = (ip: string) => get('/api/livre/1', { 'x-forwarded-for': ip });

    expect((await from('198.51.100.1')).statusCode).toBe(200);
    expect((await from('198.51.100.2')).statusCode).toBe(200);
    // O primeiro IP foi inventado pelo cliente: vale o que o proxy viu.
    expect((await from('192.0.2.9, 198.51.100.1')).statusCode).toBe(429);
  });

  it('o limite da rota separa por IP e e-mail, e o e-mail não vai para o registro', async () => {
    await start({});

    expect((await login('ana@x.com')).statusCode).toBe(201);
    expect((await login('ana@x.com')).statusCode).toBe(201);
    expect((await login('ana@x.com')).statusCode).toBe(429);
    expect((await login('bia@x.com')).statusCode).toBe(201);
    expect((await login('ana@x.com', '203.0.113.8')).statusCode).toBe(201);
    expect(note).toHaveBeenCalledTimes(1);
    expect(note.mock.calls[0][0]).toEqual({
      rule: 'entrar',
      method: 'POST',
      route: '/api/entrar',
      subject: 'ip:203.0.113.7',
    });
  });

  it('a regra por pessoa conta quem está logado, e o IP sem login', async () => {
    await start({});
    const asUser = (id: string) => get('/api/pessoa', { 'x-pessoa': id });

    expect((await get('/api/pessoa')).statusCode).toBe(200);
    expect((await get('/api/pessoa')).statusCode).toBe(429);
    expect((await asUser(USER)).statusCode).toBe(200);
    expect((await asUser(USER)).statusCode).toBe(429);
    expect((await asUser(OTHER_USER)).statusCode).toBe(200);
    expect(note.mock.calls.map(([hit]) => hit.subject)).toEqual([
      'ip:127.0.0.1',
      `user:${USER}`,
    ]);
  });
});

describe('RateLimitService', () => {
  const rule: RateLimitRule = { name: 'x', limit: 1, windowSeconds: 10 };
  const target = { method: 'POST', route: '/api/x', subject: 'ip:1' };
  const service = () =>
    new RateLimitService({
      note: jest.fn(),
    } as unknown as RateLimitHitsService);

  it('diz a espera até o fim da janela, e libera depois dela', () => {
    const limits = service();
    limits.enforce(rule, target, 0);

    expect(() => limits.enforce(rule, target, 2500)).toThrow(
      expect.objectContaining({ details: { retryInSeconds: 8 } }),
    );
    expect(() => limits.enforce(rule, target, 10_000)).not.toThrow();
  });

  it('o reset zera a conta de alguém', () => {
    const limits = service();
    limits.enforce(rule, target, 0);

    limits.reset(rule, target);

    expect(() => limits.enforce(rule, target, 1)).not.toThrow();
  });

  it('regras diferentes não dividem o contador', () => {
    const limits = service();
    limits.enforce(rule, target, 0);

    expect(() =>
      limits.enforce({ ...rule, name: 'y' }, target, 0),
    ).not.toThrow();
  });
});

describe('generalRule', () => {
  it('300 por minuto, ou o RATE_LIMIT_PER_MINUTE', () => {
    expect(generalRule({})).toEqual({
      name: 'geral',
      limit: 300,
      windowSeconds: 60,
    });
    expect(generalRule({ RATE_LIMIT_PER_MINUTE: '50' }).limit).toBe(50);
  });
});
