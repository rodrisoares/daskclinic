import type { IncomingMessage } from 'node:http';
import { Controller, Get, Module } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { genRequestId, requestIdOf } from './request-id';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const withHeader = (value?: string | string[]) =>
  ({
    headers: value === undefined ? {} : { 'x-request-id': value },
  }) as unknown as IncomingMessage;

describe('genRequestId', () => {
  it('aceita o X-Request-Id seguro que chega (proxy ou cliente)', () => {
    expect(genRequestId(withHeader('abc-123_X.9'))).toBe('abc-123_X.9');
    expect(genRequestId(withHeader(['primeiro', 'segundo']))).toBe('primeiro');
  });

  it('recusa o que não é seguro para o log e o cabeçalho: gera um UUID', () => {
    for (const bad of [
      '',
      'a'.repeat(65),
      'com espaço',
      'quebra\nlinha',
      '<script>',
      'ação',
    ]) {
      expect(genRequestId(withHeader(bad))).toMatch(UUID_RE);
    }
    expect(genRequestId(withHeader())).toMatch(UUID_RE);
  });

  it('um UUID diferente a cada requisição sem cabeçalho', () => {
    expect(genRequestId(withHeader())).not.toBe(genRequestId(withHeader()));
  });
});

describe('requestIdOf', () => {
  it('o id da requisição; vazio ou ausente, undefined', () => {
    expect(requestIdOf({ id: 'req-1' })).toBe('req-1');
    expect(requestIdOf({ id: '' })).toBeUndefined();
    expect(requestIdOf({ id: 7 })).toBeUndefined();
    expect(requestIdOf(undefined)).toBeUndefined();
  });
});

@Controller('ok')
class OkController {
  @Get()
  ok() {
    return { ok: true };
  }
}

@Module({ controllers: [OkController] })
class OkModule {}

describe('X-Request-Id na API', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [OkModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false },
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('devolve o ID que chega, quando é seguro', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/ok',
      headers: { 'x-request-id': 'do-proxy-1' },
    });

    expect(res.headers['x-request-id']).toBe('do-proxy-1');
  });

  it('gera um ID novo no lugar do inseguro, também no 404', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/nada',
      headers: { 'x-request-id': 'com espaço' },
    });

    expect(res.statusCode).toBe(404);
    expect(res.headers['x-request-id']).toMatch(UUID_RE);
  });
});
