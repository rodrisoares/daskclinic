import { Controller, Get, Module } from '@nestjs/common';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { API_PREFIX, configureApp, createApp } from './app.factory';

@Controller('exemplo')
class ExampleController {
  @Get()
  read() {
    return { ok: true };
  }
}

@Module({ controllers: [ExampleController] })
class ExampleModule {}

/** Liga a API sem abrir porta: as requisições vão por `inject`. */
async function ready(app: NestFastifyApplication) {
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

describe('configureApp', () => {
  let app: NestFastifyApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ExampleModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
      { logger: false },
    );
    configureApp(app);
    await ready(app);
  });

  afterEach(async () => {
    await app.close();
  });

  it('põe todas as rotas sob o prefixo /api', async () => {
    expect(API_PREFIX).toBe('api');

    const res = await app.inject({ method: 'GET', url: '/api/exemplo' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
  });

  it('não responde à rota sem o prefixo', async () => {
    const res = await app.inject({ method: 'GET', url: '/exemplo' });

    expect(res.statusCode).toBe(404);
  });
});

describe('createApp', () => {
  it('sobe a API sobre o Fastify e responde 404 em JSON a uma rota que não existe', async () => {
    const app = await ready(await createApp({ logger: false }));

    try {
      const res = await app.inject({ method: 'GET', url: '/api/nao-existe' });

      expect(res.statusCode).toBe(404);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.json()).toMatchObject({ statusCode: 404 });
    } finally {
      await app.close();
    }
  });
});
