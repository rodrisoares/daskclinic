import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { MissingRlsContextError } from '../../prisma/rls-client';
import {
  describeException,
  fieldsFromIndexName,
  uniqueFields,
} from './describe-exception';
import { DomainException } from './domain.exception';
import { ErrorCode } from './error-codes';

const prismaError = (code: string, meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError('falhou para ana@x.com', {
    code,
    clientVersion: '7.10.1',
    meta,
  });

/** Um erro do Fastify, com o status e o código dele. */
const fastifyError = (statusCode: number, code: string) =>
  Object.assign(new Error('Request body is too large'), { statusCode, code });

describe('describeException', () => {
  it('a DomainException sai com o código, a mensagem e os detalhes dela', () => {
    expect(
      describeException(
        new DomainException({
          code: ErrorCode.CONFLICT,
          message: 'O horário já foi ocupado.',
          details: { slot: '10:00' },
        }),
      ),
    ).toEqual({
      status: 409,
      code: 'CONFLICT',
      message: 'O horário já foi ocupado.',
      details: { slot: '10:00' },
      unexpected: false,
    });
  });

  it('a DomainException de indisponibilidade não conta como falha', () => {
    const described = describeException(
      new DomainException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'O banco não respondeu.',
      }),
    );

    expect(described).toMatchObject({ status: 503, unexpected: false });
  });

  it('a DomainException 500 conta como falha', () => {
    expect(
      describeException(
        new DomainException({
          code: ErrorCode.INTERNAL_ERROR,
          message: 'Falhou.',
        }),
      ).unexpected,
    ).toBe(true);
  });

  it('as exceções do Nest saem com o texto padrão do status, em português', () => {
    expect(describeException(new NotFoundException())).toEqual({
      status: 404,
      code: 'NOT_FOUND',
      message: 'Não encontrado.',
      details: null,
      unexpected: false,
    });
    expect(
      describeException(new ForbiddenException('Forbidden resource')),
    ).toMatchObject({
      code: 'FORBIDDEN',
      message: 'Você não tem permissão para fazer isso.',
    });
    expect(describeException(new ConflictException())).toMatchObject({
      status: 409,
      code: 'CONFLICT',
    });
  });

  it('a rota que não existe ganha um texto próprio', () => {
    expect(
      describeException(new NotFoundException('Cannot GET /api/nada')),
    ).toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
      message: 'Endereço não encontrado na API.',
    });
  });

  it('o id que não é UUID (ParseUUIDPipe) ganha um texto próprio', () => {
    expect(
      describeException(
        new BadRequestException('Validation failed (uuid is expected)'),
      ),
    ).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Identificador inválido.',
    });
  });

  it('o JSON quebrado que o Nest recebe do Fastify vira um texto próprio', () => {
    expect(
      describeException(
        new BadRequestException(
          "Body is not valid JSON but content-type is set to 'application/json'",
        ),
      ),
    ).toMatchObject({ status: 400, message: 'O envio não é um JSON válido.' });
    expect(
      describeException(
        new BadRequestException('Unexpected token } in JSON at position 9'),
      ).message,
    ).toBe('O envio não é um JSON válido.');
    expect(
      describeException(
        new BadRequestException(
          "Body cannot be empty when content-type is set to 'application/json'",
        ),
      ).message,
    ).toBe('O envio veio vazio, mas o tipo dele diz que é JSON.');
  });

  it('o 5xx do Nest não mostra o detalhe técnico', () => {
    expect(
      describeException(
        new InternalServerErrorException('conexão recusada em 10.0.0.5'),
      ),
    ).toEqual({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Ocorreu um erro inesperado. Tente de novo em instantes.',
      details: null,
      unexpected: true,
    });
    expect(describeException(new ServiceUnavailableException())).toMatchObject({
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
    });
  });

  it('uma resposta do Nest sem mensagem fica com o texto do status', () => {
    expect(
      describeException(new HttpException({ motivo: 1 }, 400)),
    ).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
  });

  it('um status fora da lista cai no código genérico', () => {
    expect(describeException(new HttpException('teapot', 418))).toMatchObject({
      status: 418,
      code: 'BAD_REQUEST',
      message: 'Não foi possível atender a requisição.',
    });
  });

  it.each([
    [
      413,
      'FST_ERR_CTP_BODY_TOO_LARGE',
      'PAYLOAD_TOO_LARGE',
      'O envio passou do tamanho máximo permitido.',
    ],
    [
      415,
      'FST_ERR_CTP_INVALID_MEDIA_TYPE',
      'UNSUPPORTED_MEDIA_TYPE',
      'Formato de envio não aceito.',
    ],
    [
      400,
      'FST_ERR_CTP_EMPTY_JSON_BODY',
      'VALIDATION_ERROR',
      'O envio veio vazio, mas o tipo dele diz que é JSON.',
    ],
    [
      400,
      'FST_ERR_CTP_INVALID_JSON_BODY',
      'VALIDATION_ERROR',
      'O envio não é um JSON válido.',
    ],
    [
      400,
      'FST_ERR_CTP_INVALID_CONTENT_LENGTH',
      'VALIDATION_ERROR',
      'O tamanho informado não bate com o que foi enviado.',
    ],
    [
      400,
      'FST_ERR_BAD_URL',
      'VALIDATION_ERROR',
      'O endereço tem caracteres inválidos.',
    ],
    [
      408,
      'FST_ERR_OUTRO',
      'BAD_REQUEST',
      'Não foi possível atender a requisição.',
    ],
  ])(
    'o erro %i do Fastify (%s) vira %s',
    (statusCode, fastifyCode, code, message) => {
      expect(describeException(fastifyError(statusCode, fastifyCode))).toEqual({
        status: statusCode,
        code,
        message,
        details: null,
        unexpected: false,
      });
    },
  );

  it('um erro de fora com status 5xx conta como falha inesperada', () => {
    expect(describeException(fastifyError(500, 'FST_ERR_X'))).toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
      unexpected: true,
    });
  });

  it.each([
    ['um Error', new Error('quebrou')],
    ['o erro do contexto do RLS', new MissingRlsContextError()],
    ['um texto', 'quebrou'],
    ['nada', undefined],
    ['um status inválido', { statusCode: 'abc' }],
    ['um status fora de 4xx', { statusCode: 302 }],
  ])('%s vira 500 INTERNAL_ERROR', (_name, exception) => {
    expect(describeException(exception)).toEqual({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Ocorreu um erro inesperado. Tente de novo em instantes.',
      details: null,
      unexpected: true,
    });
  });

  describe('erros do Prisma', () => {
    it('P2002: já existe, com os campos em details.fields', () => {
      expect(
        describeException(prismaError('P2002', { target: ['email'] })),
      ).toEqual({
        status: 409,
        code: 'ALREADY_EXISTS',
        message: 'Já existe um registro com esses dados.',
        details: {
          fields: { email: ['Já existe um registro com este valor.'] },
        },
        unexpected: false,
      });
    });

    it('P2002 sem os campos: sem details', () => {
      expect(describeException(prismaError('P2002')).details).toBeNull();
    });

    it.each([
      ['P2025', 404, 'NOT_FOUND', 'Registro não encontrado.'],
      [
        'P2003',
        409,
        'CONFLICT',
        'Um registro ligado a este não existe ou não pode mudar.',
      ],
      [
        'P2000',
        400,
        'VALIDATION_ERROR',
        'Um dos valores passou do tamanho máximo.',
      ],
      [
        'P2020',
        400,
        'VALIDATION_ERROR',
        'Um dos valores está fora do limite permitido.',
      ],
    ])('%s vira %i %s', (prismaCode, status, code, message) => {
      expect(describeException(prismaError(prismaCode))).toEqual({
        status,
        code,
        message,
        details: null,
        unexpected: false,
      });
    });

    it('outro código do Prisma é uma falha, sem a mensagem dele', () => {
      expect(describeException(prismaError('P2034'))).toMatchObject({
        status: 500,
        code: 'INTERNAL_ERROR',
        message: 'Ocorreu um erro inesperado. Tente de novo em instantes.',
        unexpected: true,
      });
    });
  });
});

describe('uniqueFields', () => {
  it('lê os campos do target, em lista ou em texto', () => {
    expect(uniqueFields({ target: ['clinicId', 'cpf'] })).toEqual([
      'clinicId',
      'cpf',
    ]);
    expect(uniqueFields({ target: 'email' })).toEqual(['email']);
  });

  it('lê os campos do erro do adaptador do pg (Prisma 7)', () => {
    expect(
      uniqueFields({
        modelName: 'Patient',
        driverAdapterError: {
          cause: {
            kind: 'UniqueConstraintViolation',
            constraint: { fields: ['clinicId', 'cpf'] },
          },
        },
      }),
    ).toEqual(['clinicId', 'cpf']);
  });

  it('lê os campos do nome do índice, como o adaptador do pg manda', () => {
    expect(
      uniqueFields({
        modelName: 'ErrorLog',
        driverAdapterError: {
          cause: {
            kind: 'UniqueConstraintViolation',
            constraint: {
              index: 'ErrorLog_method_endpoint_statusCode_messageHash_key',
            },
            table: 'ErrorLog',
          },
        },
      }),
    ).toEqual(['method', 'endpoint', 'statusCode', 'messageHash']);
    // Sem a tabela no erro, vale o modelo.
    expect(
      uniqueFields({
        modelName: 'Patient',
        driverAdapterError: {
          cause: { constraint: { index: 'Patient_clinicId_cpf_key' } },
        },
      }),
    ).toEqual(['clinicId', 'cpf']);
  });

  it('sem nada conhecido, lista vazia', () => {
    expect(uniqueFields(undefined)).toEqual([]);
    expect(
      uniqueFields({
        driverAdapterError: {
          cause: { constraint: { index: 'Patient_cpf_key' } },
        },
      }),
    ).toEqual([]);
    expect(uniqueFields({ target: '' })).toEqual([]);
    expect(uniqueFields({ driverAdapterError: { cause: {} } })).toEqual([]);
  });
});

describe('fieldsFromIndexName', () => {
  it('o nome padrão do Prisma dá os campos', () => {
    expect(fieldsFromIndexName('User_email_key', 'User')).toEqual(['email']);
  });

  it('fora do padrão, de outra tabela ou cortado: nada', () => {
    expect(fieldsFromIndexName('User_pkey', 'User')).toEqual([]);
    expect(fieldsFromIndexName('User_email_key', 'Patient')).toEqual([]);
    expect(fieldsFromIndexName('User__key', 'User')).toEqual([]);
    expect(fieldsFromIndexName('User_key', 'User')).toEqual([]);
    expect(fieldsFromIndexName('User_1a_key', 'User')).toEqual([]);
    expect(fieldsFromIndexName('meu_indice_proprio', 'User')).toEqual([]);
    expect(fieldsFromIndexName(`User_${'a'.repeat(54)}_key`, 'User')).toEqual(
      [],
    );
  });
});
