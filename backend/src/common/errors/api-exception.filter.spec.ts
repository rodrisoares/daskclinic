import {
  Body,
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  Injectable,
  Logger,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import type { FastifyRequest } from 'fastify';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import {
  type ErrorRecord,
  ErrorLogService,
} from '../../modules/error-log/error-log.service';
import { setRequestIdentity } from '../context/request-context';
import {
  ApiExceptionFilter,
  type ErrorResponseBody,
  type FrameworkReply,
  errorResponseBody,
  sendFrameworkError,
} from './api-exception.filter';
import { DomainException } from './domain.exception';
import { ErrorCode } from './error-codes';

const USER = '00000001-0000-4000-8000-000000000000';
const CLINIC = '00000002-0000-4000-8000-000000000000';
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Faz o papel do guard de login: quem pede vem nos cabeçalhos. */
@Injectable()
class HeaderIdentityGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const userId = request.headers['x-user'];
    const clinicId = request.headers['x-clinic'];
    setRequestIdentity({
      userId: typeof userId === 'string' ? userId : undefined,
      clinicId: typeof clinicId === 'string' ? clinicId : undefined,
    });
    return true;
  }
}

@Controller('falhas')
@UseGuards(HeaderIdentityGuard)
class FailingController {
  @Get('dominio')
  domain(): never {
    throw new DomainException({
      code: ErrorCode.CONFLICT,
      message: 'O horário já foi ocupado.',
      details: { slot: '10:00' },
    });
  }

  @Get('inesperada')
  unexpected(): never {
    throw new Error('falhou para ana@x.com com o CPF 123.456.789-00');
  }

  @Get('prisma')
  prisma(): never {
    throw new Prisma.PrismaClientKnownRequestError('Unique constraint', {
      code: 'P2002',
      clientVersion: '7.10.1',
      meta: { target: ['email'] },
    });
  }

  @Get('uuid/:id')
  uuid(@Param('id', ParseUUIDPipe) id: string): { id: string } {
    return { id };
  }

  @Post('eco')
  echo(@Body() body: unknown): unknown {
    return body;
  }
}

@Module({ controllers: [FailingController] })
class FailingModule {}

describe('ApiExceptionFilter na API', () => {
  let app: NestFastifyApplication;
  const record = jest.fn<Promise<void>, [ErrorRecord]>();
  let logError: jest.SpiedFunction<Logger['error']>;

  beforeEach(async () => {
    record.mockReset();
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      imports: [FailingModule],
      providers: [{ provide: ErrorLogService, useValue: { record } }],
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
    logError.mockRestore();
  });

  const get = (url: string, headers: Record<string, string> = {}) =>
    app.inject({ method: 'GET', url, headers });

  it('a recusa da API sai no formato comum, com código, horário e ID', async () => {
    const before = Date.now();
    const res = await get('/api/falhas/dominio?nome=Ana', {
      'x-request-id': 'pedido-1',
    });

    expect(res.statusCode).toBe(409);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.headers['x-request-id']).toBe('pedido-1');
    const body = res.json<ErrorResponseBody>();
    expect(body).toEqual({
      error: {
        code: 'CONFLICT',
        message: 'O horário já foi ocupado.',
        details: { slot: '10:00' },
      },
      statusCode: 409,
      path: '/api/falhas/dominio',
      timestamp: body.timestamp,
      requestId: 'pedido-1',
    });
    const at = Date.parse(body.timestamp);
    expect(body.timestamp).toMatch(/Z$/);
    expect(at).toBeGreaterThanOrEqual(before - 1000);
    expect(at).toBeLessThanOrEqual(Date.now() + 1000);
    expect(record).not.toHaveBeenCalled();
    expect(logError).not.toHaveBeenCalled();
  });

  it('a falha inesperada esconde o detalhe, vai para o log e para o registro sem dados pessoais', async () => {
    const res = await get('/api/falhas/inesperada?cpf=12345678900', {
      'x-user': USER,
      'x-clinic': CLINIC,
    });

    expect(res.statusCode).toBe(500);
    const body = res.json<ErrorResponseBody>();
    expect(body.error).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Ocorreu um erro inesperado. Tente de novo em instantes.',
      details: null,
    });
    expect(body.requestId).toMatch(UUID_RE);
    expect(res.headers['x-request-id']).toBe(body.requestId);
    expect(JSON.stringify(body)).not.toContain('ana@x.com');

    expect(record).toHaveBeenCalledTimes(1);
    const [recorded] = record.mock.calls[0];
    expect(recorded).toEqual({
      method: 'GET',
      endpoint: '/api/falhas/inesperada',
      statusCode: 500,
      message: 'falhou para [email] com o CPF [cpf]',
      stack: recorded.stack,
      userId: USER,
      clinicId: CLINIC,
      requestId: body.requestId,
    });
    expect(recorded.stack).toContain('[email]');
    expect(JSON.stringify(record.mock.calls)).not.toContain('ana@x.com');

    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError.mock.calls[0][0]).toBe(
      'GET /api/falhas/inesperada → 500: falhou para [email] com o CPF [cpf]',
    );
  });

  it('sem ninguém logado, o registro vai sem usuário e sem clínica', async () => {
    await get('/api/falhas/inesperada');

    const [recorded] = record.mock.calls[0];
    expect(recorded.userId).toBeUndefined();
    expect(recorded.clinicId).toBeUndefined();
  });

  it('o erro do Prisma sai traduzido, sem ir para o registro', async () => {
    const res = await get('/api/falhas/prisma');

    expect(res.statusCode).toBe(409);
    expect(res.json<ErrorResponseBody>().error).toEqual({
      code: 'ALREADY_EXISTS',
      message: 'Já existe um registro com esses dados.',
      details: {
        fields: { email: ['Já existe um registro com este valor.'] },
      },
    });
    expect(record).not.toHaveBeenCalled();
  });

  it('a rota que não existe: 404 no formato comum', async () => {
    const res = await get('/api/nao-existe');

    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({
      error: {
        code: 'NOT_FOUND',
        message: 'Endereço não encontrado na API.',
        details: null,
      },
      statusCode: 404,
      path: '/api/nao-existe',
    });
    expect(res.headers['x-request-id']).toMatch(UUID_RE);
  });

  it('o id que não é UUID: 400 com texto próprio', async () => {
    const res = await get('/api/falhas/uuid/123');

    expect(res.statusCode).toBe(400);
    expect(res.json<ErrorResponseBody>().error).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Identificador inválido.',
      details: null,
    });
  });

  describe('erros do Fastify, antes da rota', () => {
    const post = (payload: string, contentType: string) =>
      app.inject({
        method: 'POST',
        url: '/api/falhas/eco',
        payload,
        headers: { 'content-type': contentType },
      });

    it('JSON quebrado: 400', async () => {
      const res = await post('{"nome": ', 'application/json');

      expect(res.statusCode).toBe(400);
      expect(res.json<ErrorResponseBody>().error).toEqual({
        code: 'VALIDATION_ERROR',
        message: 'O envio não é um JSON válido.',
        details: null,
      });
    });

    it('JSON vazio: 400', async () => {
      const res = await post('', 'application/json');

      expect(res.statusCode).toBe(400);
      expect(res.json<ErrorResponseBody>().error.message).toBe(
        'O envio veio vazio, mas o tipo dele diz que é JSON.',
      );
    });

    it('tipo de conteúdo que a API não lê: 415', async () => {
      const res = await post('<a/>', 'application/xml');

      expect(res.statusCode).toBe(415);
      expect(res.json<ErrorResponseBody>().error).toEqual({
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: 'Formato de envio não aceito.',
        details: null,
      });
    });

    it('corpo acima de 1 MB: 413, e a API segue respondendo', async () => {
      const big = JSON.stringify({ texto: 'x'.repeat(1024 * 1024 + 10) });
      const res = await post(big, 'application/json');

      expect(res.statusCode).toBe(413);
      expect(res.json<ErrorResponseBody>().error).toEqual({
        code: 'PAYLOAD_TOO_LARGE',
        message: 'O envio passou do tamanho máximo permitido.',
        details: null,
      });
      expect(record).not.toHaveBeenCalled();
      expect((await post('{"ok":true}', 'application/json')).json()).toEqual({
        ok: true,
      });
    });

    it('endereço com código % inválido: 400 no formato comum, com o ID', async () => {
      const res = await get('/api/falhas/%FF');

      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'O endereço tem caracteres inválidos.',
        },
        statusCode: 400,
      });
      expect(res.headers['x-request-id']).toMatch(UUID_RE);
      expect(res.json<ErrorResponseBody>().requestId).toBe(
        res.headers['x-request-id'],
      );
    });
  });
});

describe('ApiExceptionFilter sem o registro de erros', () => {
  it('a falha inesperada só vai para o log', async () => {
    const logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      imports: [FailingModule],
    }).compile();
    const app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false },
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    try {
      const res = await app.inject({
        method: 'GET',
        url: '/api/falhas/inesperada',
      });

      expect(res.statusCode).toBe(500);
      expect(logError).toHaveBeenCalledTimes(1);
    } finally {
      await app.close();
      logError.mockRestore();
    }
  });
});

describe('errorResponseBody', () => {
  it('monta o corpo com o horário recebido e sem a query string', () => {
    expect(
      errorResponseBody(
        {
          status: 404,
          code: ErrorCode.NOT_FOUND,
          message: 'Não encontrado.',
          details: undefined,
          unexpected: false,
        },
        { url: '/api/pacientes?busca=Ana', id: '' },
        new Date('2026-12-21T12:00:00.000Z'),
      ),
    ).toEqual({
      error: { code: 'NOT_FOUND', message: 'Não encontrado.', details: null },
      statusCode: 404,
      path: '/api/pacientes',
      timestamp: '2026-12-21T12:00:00.000Z',
      requestId: null,
    });
  });
});

describe('sendFrameworkError', () => {
  it('responde no formato comum e devolve o ID', () => {
    const send = jest.fn();
    const reply: FrameworkReply = {
      header: jest.fn(),
      status: jest.fn(() => ({ send })),
    };
    const error = Object.assign(new Error('bad url'), {
      code: 'FST_ERR_BAD_URL',
      statusCode: 400,
    });

    sendFrameworkError(error, { url: '/api/%FF', id: 'pedido-9' }, reply);

    expect(reply.header).toHaveBeenCalledWith('x-request-id', 'pedido-9');
    expect(reply.status).toHaveBeenCalledWith(400);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'O endereço tem caracteres inválidos.',
          details: null,
        },
        requestId: 'pedido-9',
      }),
    );
  });
});

describe('sendFrameworkError sem o ID do pedido', () => {
  it('responde do mesmo jeito, sem o cabeçalho', () => {
    const send = jest.fn();
    const reply: FrameworkReply = {
      header: jest.fn(),
      status: jest.fn(() => ({ send })),
    };
    sendFrameworkError(new Error('x'), { url: '/api/x', id: '' }, reply);
    expect(reply.header).not.toHaveBeenCalled();
    expect(reply.status).toHaveBeenCalledWith(500);
  });
});

describe('ApiExceptionFilter direto', () => {
  it('com a resposta já enviada, só registra', () => {
    const record = jest.fn();
    const send = jest.fn();
    const logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const filter = new ApiExceptionFilter({ record });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ sent: true, status: () => ({ send }) }),
        getRequest: () => ({ method: 'GET', url: '/api/fluxo', id: 'r1' }),
      }),
    };

    try {
      filter.catch(new Error('cortou'), host as never);

      expect(record).toHaveBeenCalledTimes(1);
      expect(send).not.toHaveBeenCalled();
    } finally {
      logError.mockRestore();
    }
  });
});
