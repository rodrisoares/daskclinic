import { Global, Logger, Module } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { Prisma } from '@prisma/client';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { setRequestIdentity } from '../../common/context/request-context';
import type { ErrorResponseBody } from '../../common/errors/api-exception.filter';
import { PrismaService } from '../../prisma/prisma.service';
import { RateLimitModule } from '../rate-limit/rate-limit.module';
import { ErrorLogModule } from './error-log.module';
import { type ErrorRecord, ErrorLogService } from './error-log.service';

const CLINIC = '00000002-0000-4000-8000-000000000000';
const USER = '00000001-0000-4000-8000-000000000000';

const valid = {
  message: 'Cannot read properties of undefined',
  stack: 'TypeError: x\n    at Agenda (http://localhost:5173/assets/a.js:1:2)',
  path: '/app/agenda',
  kind: 'screen',
};

describe('POST /api/client-errors', () => {
  const executeRaw = jest.fn<Promise<number>, [Prisma.Sql]>();
  let app: NestFastifyApplication;
  let record: jest.SpyInstance<Promise<void>, [ErrorRecord, Date?]>;
  let logError: jest.SpyInstance;

  @Global()
  @Module({
    providers: [
      { provide: PrismaService, useValue: { $executeRaw: executeRaw } },
    ],
    exports: [PrismaService],
  })
  class FakePrismaModule {}

  beforeEach(async () => {
    executeRaw.mockReset().mockResolvedValue(1);
    const moduleRef = await Test.createTestingModule({
      imports: [FakePrismaModule, RateLimitModule, ErrorLogModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false },
    );
    configureApp(app);
    record = jest.spyOn(app.get(ErrorLogService), 'record');
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  const start = async () => {
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  };

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  const send = (payload: object, headers: Record<string, string> = {}) =>
    app.inject({ method: 'POST', url: '/api/client-errors', headers, payload });

  it('grava como FRONT, com o código da tela e onde quebrou', async () => {
    await start();
    const res = await send(valid, { 'x-request-id': 'K7M2-9QXA' });

    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
    expect(record).toHaveBeenCalledWith({
      method: 'FRONT',
      endpoint: '/app/agenda',
      statusCode: 0,
      message: valid.message,
      stack: `Onde: tela, com a moldura\n${valid.stack}`,
      userId: undefined,
      clinicId: undefined,
      requestId: 'K7M2-9QXA',
    });
    expect(executeRaw).toHaveBeenCalledTimes(1);
  });

  it('leva a pessoa e a clínica de quem está logado', async () => {
    app
      .getHttpAdapter()
      .getInstance()
      .addHook('preHandler', (_request, _reply, done) => {
        setRequestIdentity({ userId: USER, clinicId: CLINIC });
        done();
      });
    await start();
    await send({ ...valid, kind: 'loose' });

    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER, clinicId: CLINIC }),
    );
  });

  it('o log sai sem dados pessoais nem o token do endereço', async () => {
    await start();
    await send({
      message: 'falhou para ana@clinica.com',
      path: '/orcamento/aZ81kQ0pLm',
      kind: 'page',
    });

    expect(logError).toHaveBeenCalledWith(
      'FRONT /orcamento/:id: falhou para [email]',
      'Onde: página inteira',
    );
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: '/orcamento/:id' }),
    );
  });

  it.each([
    ['sem mensagem', { message: '' }],
    ['mensagem longa', { message: 'x'.repeat(501) }],
    ['pilha longa', { stack: 'x'.repeat(8001) }],
    ['caminho com busca', { path: '/entrar?email=ana@x.com' }],
    ['endereço de fora', { path: 'https://x.com/' }],
    ['tipo desconhecido', { kind: 'outro' }],
    ['campo a mais', { email: 'ana@x.com' }],
  ])('recusa: %s', async (_name, extra) => {
    await start();
    const res = await send({ ...valid, ...extra });

    expect(res.statusCode).toBe(400);
    expect(res.json<ErrorResponseBody>().error.code).toBe('VALIDATION_ERROR');
    expect(record).not.toHaveBeenCalled();
  });

  it('com o banco fora, responde 204 e só avisa no log', async () => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    executeRaw.mockRejectedValue(new Error('sem banco'));
    await start();

    expect((await send(valid)).statusCode).toBe(204);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('recusa o excesso de erros do mesmo endereço', async () => {
    await start();
    const statuses: number[] = [];
    for (let i = 0; i < 31; i += 1)
      statuses.push((await send(valid)).statusCode);

    expect(statuses.filter((s) => s === 204)).toHaveLength(30);
    expect(statuses.at(-1)).toBe(429);
  });
});
