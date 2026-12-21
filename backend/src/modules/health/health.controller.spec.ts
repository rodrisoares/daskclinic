import { Global, Module } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import type { ErrorResponseBody } from '../../common/errors/api-exception.filter';
import { ErrorLogService } from '../error-log/error-log.service';
import { HealthModule } from './health.module';
import { type CheckStatus, HealthService } from './health.service';
import { PrismaService } from '../../prisma/prisma.service';

const record = jest.fn();

/** O Prisma e o registro de erros falsos, globais como os de verdade. */
@Global()
@Module({
  providers: [
    { provide: PrismaService, useValue: {} },
    { provide: ErrorLogService, useValue: { record } },
  ],
  exports: [PrismaService, ErrorLogService],
})
class FakeGlobalsModule {}

describe('rotas de saúde', () => {
  let app: NestFastifyApplication;
  const state: { database: CheckStatus; memory: CheckStatus } = {
    database: 'up',
    memory: 'up',
  };

  beforeEach(async () => {
    state.database = 'up';
    state.memory = 'up';
    record.mockReset();
    jest
      .spyOn(HealthService.prototype, 'database')
      .mockImplementation(() => Promise.resolve(state.database));
    jest
      .spyOn(HealthService.prototype, 'memory')
      .mockImplementation(() => state.memory);
    const moduleRef = await Test.createTestingModule({
      imports: [FakeGlobalsModule, HealthModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false },
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  const get = (url: string) => app.inject({ method: 'GET', url });

  it('GET /api/health: 200 com o banco e a memória em dia', async () => {
    const res = await get('/api/health');

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      status: 'ok',
      checks: { database: { status: 'up' }, memory: { status: 'up' } },
    });
  });

  it('GET /api/health com o banco fora: 503 no formato comum, sem ir para o registro', async () => {
    state.database = 'down';

    const res = await get('/api/health');

    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'A API está no ar, mas o banco de dados não respondeu.',
        details: {
          status: 'error',
          checks: { database: { status: 'down' }, memory: { status: 'up' } },
        },
      },
      statusCode: 503,
      path: '/api/health',
    });
    expect(record).not.toHaveBeenCalled();
  });

  it('GET /api/health com a memória acima do teto: 503', async () => {
    state.memory = 'down';

    const res = await get('/api/health');

    expect(res.statusCode).toBe(503);
    expect(res.json<ErrorResponseBody>().error.message).toBe(
      'A API está com a memória acima do limite.',
    );
  });

  it('GET /api/health/live: o processo responde, sem o banco', async () => {
    state.database = 'down';

    const res = await get('/api/health/live');

    expect(res.statusCode).toBe(200);
    const body = res.json<{ status: string; uptimeSeconds: number }>();
    expect(body.status).toBe('ok');
    expect(Number.isInteger(body.uptimeSeconds)).toBe(true);
    expect(HealthService.prototype.database).not.toHaveBeenCalled();
  });

  it('GET /api/ping: 200 sempre, com a situação do banco', async () => {
    const up = (await get('/api/ping')).json<{ timestamp: string }>();
    expect(up).toEqual({ ok: true, db: 'up', timestamp: up.timestamp });
    expect(up.timestamp).toMatch(/Z$/);

    state.database = 'down';
    const res = await get('/api/ping');

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, db: 'down' });
  });

  it('as rotas ficam sob o prefixo /api', async () => {
    expect((await get('/health')).statusCode).toBe(404);
    expect((await get('/ping')).statusCode).toBe(404);
  });
});
