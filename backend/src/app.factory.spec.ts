import { Controller, Get, Module } from '@nestjs/common';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { API_PREFIX, configureApp, createApp } from './app.factory';
import { PrismaService } from './prisma/prisma.service';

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
  const originalUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    // Sem banco nos testes unitários: a URL só monta o pool, que não conecta
    // sem uma consulta, e a conferência do papel é trocada por uma vazia.
    process.env.DATABASE_URL =
      'postgresql://daskclinic_app:x@127.0.0.1:1/daskclinic';
    jest
      .spyOn(PrismaService.prototype, 'checkAppRole')
      .mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
  });

  it('confere o banco ao subir', async () => {
    const app = await ready(await createApp({ logger: false }));

    try {
      expect(PrismaService.prototype.checkAppRole).toHaveBeenCalledTimes(1);
    } finally {
      await app.close();
    }
  });

  it('não sobe quando a conferência do banco recusa', async () => {
    jest
      .spyOn(PrismaService.prototype, 'checkAppRole')
      .mockRejectedValue(new Error('A API não sobe sem o RLS: teste'));
    const app = await createApp({ logger: false });

    try {
      await expect(app.init()).rejects.toThrow('A API não sobe sem o RLS');
    } finally {
      await app.close();
    }
  });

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
