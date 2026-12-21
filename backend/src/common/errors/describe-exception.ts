import { HttpException, HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DomainException } from './domain.exception';
import { ErrorCode, codeFromStatus, messageFromStatus } from './error-codes';

/** Como um erro sai na resposta, e se ele é uma falha do servidor. */
export interface ErrorDescription {
  status: number;
  code: ErrorCode;
  /** Texto em português, para a pessoa que usa o sistema. */
  message: string;
  details: unknown;
  /**
   * Falha que ninguém esperava (5xx): vai para o log de erros e para o
   * registro de erros. As recusas (4xx) e a indisponibilidade avisada (503
   * da saúde) ficam de fora.
   */
  unexpected: boolean;
}

/** O 404 do Nest para uma rota que não existe: "Cannot GET /api/x". */
const ROUTE_NOT_FOUND = /^Cannot [A-Z]+ \//;
/** O 400 do `ParseUUIDPipe`: "Validation failed (uuid is expected)". */
const UUID_PIPE = /^Validation failed \(uuid/i;

/** Textos próprios para os erros do Fastify, pelo código dele. */
const FASTIFY_MESSAGES: Readonly<Record<string, string>> = {
  FST_ERR_CTP_EMPTY_JSON_BODY:
    'O envio veio vazio, mas o tipo dele diz que é JSON.',
  FST_ERR_CTP_INVALID_JSON_BODY: 'O envio não é um JSON válido.',
  FST_ERR_CTP_INVALID_CONTENT_LENGTH:
    'O tamanho informado não bate com o que foi enviado.',
  FST_ERR_BAD_URL: 'O endereço tem caracteres inválidos.',
};

/**
 * Os 400 que o Nest monta a partir do erro do JSON do corpo: ele troca o erro
 * do Fastify por um `BadRequestException` com o texto em inglês.
 */
const EMPTY_JSON_BODY = /^Body cannot be empty/i;
const JSON_BODY_ERROR = /JSON|Unexpected (token|end)/i;

/**
 * Traduz qualquer erro para o formato comum da API. Só a `DomainException`
 * leva a mensagem dela para a resposta: as outras exceções saem com o texto
 * padrão do status, em português, e uma falha do servidor nunca mostra o
 * detalhe técnico.
 */
export function describeException(exception: unknown): ErrorDescription {
  if (exception instanceof DomainException) {
    const status = exception.getStatus();
    return {
      status,
      code: exception.code,
      message: exception.message,
      details: exception.details,
      unexpected: isUnexpected(status, exception.code),
    };
  }

  if (exception instanceof HttpException) {
    return fromHttpException(exception);
  }

  if (exception instanceof Prisma.PrismaClientKnownRequestError) {
    return fromPrismaError(exception);
  }

  const status = clientErrorStatus(exception);
  if (status !== undefined) {
    const fastifyCode = (exception as { code?: unknown }).code;
    return plain(
      status,
      (typeof fastifyCode === 'string' && FASTIFY_MESSAGES[fastifyCode]) ||
        messageFromStatus(status),
    );
  }

  return plain(HttpStatus.INTERNAL_SERVER_ERROR);
}

function isUnexpected(status: number, code: ErrorCode): boolean {
  return status >= 500 && code !== ErrorCode.SERVICE_UNAVAILABLE;
}

function plain(
  status: number,
  message: string = messageFromStatus(status),
  details: unknown = null,
): ErrorDescription {
  const code = codeFromStatus(status);
  return {
    status,
    code,
    message,
    details,
    unexpected: isUnexpected(status, code),
  };
}

function fromHttpException(exception: HttpException): ErrorDescription {
  const status = exception.getStatus();
  if (status >= 500) return plain(status);

  const raw = exception.getResponse();
  const text =
    typeof raw === 'string'
      ? raw
      : typeof (raw as { message?: unknown }).message === 'string'
        ? (raw as { message: string }).message
        : '';

  if (status === Number(HttpStatus.NOT_FOUND) && ROUTE_NOT_FOUND.test(text)) {
    return plain(status, 'Endereço não encontrado na API.');
  }
  if (status === Number(HttpStatus.BAD_REQUEST)) {
    if (UUID_PIPE.test(text)) return plain(status, 'Identificador inválido.');
    if (EMPTY_JSON_BODY.test(text)) {
      return plain(status, FASTIFY_MESSAGES.FST_ERR_CTP_EMPTY_JSON_BODY);
    }
    if (JSON_BODY_ERROR.test(text)) {
      return plain(status, FASTIFY_MESSAGES.FST_ERR_CTP_INVALID_JSON_BODY);
    }
  }
  return plain(status);
}

/** O status de um erro de fora do Nest (o Fastify) que recusa o pedido (4xx). */
function clientErrorStatus(exception: unknown): number | undefined {
  if (typeof exception !== 'object' || exception === null) return undefined;
  const status = (exception as { statusCode?: unknown }).statusCode;
  return typeof status === 'number' &&
    Number.isInteger(status) &&
    status >= 400 &&
    status < 500
    ? status
    : undefined;
}

/** Os campos de um índice único que recusou a gravação (P2002). */
export function uniqueFields(meta: unknown): string[] {
  const record = (meta ?? {}) as Record<string, unknown>;
  const target = record.target;
  if (Array.isArray(target)) return target.map(String);
  if (typeof target === 'string' && target) return [target];
  // Prisma 7 com o adaptador do pg: o que houver vem no erro do adaptador.
  const cause = (
    record.driverAdapterError as
      | {
          cause?: {
            constraint?: { fields?: unknown; index?: unknown };
            table?: unknown;
          };
        }
      | undefined
  )?.cause;
  const fields = cause?.constraint?.fields;
  if (Array.isArray(fields)) return fields.map(String);
  const index = cause?.constraint?.index;
  const table = cause?.table ?? record.modelName;
  return typeof index === 'string' && typeof table === 'string'
    ? fieldsFromIndexName(index, table)
    : [];
}

/** O teto dos nomes no Postgres: um nome maior chega cortado. */
const PG_NAME_MAX = 63;

/**
 * Os campos de um índice único pelo nome padrão do Prisma,
 * `<Tabela>_<campo>_<campo>_key`. O adaptador do pg manda o nome do índice,
 * e não os campos, sempre que o Postgres informa o nome. Um nome fora do
 * padrão, ou cortado no teto do Postgres, não dá os campos.
 */
export function fieldsFromIndexName(index: string, table: string): string[] {
  const prefix = `${table}_`;
  const suffix = '_key';
  if (
    index.length >= PG_NAME_MAX ||
    !index.startsWith(prefix) ||
    !index.endsWith(suffix) ||
    index.length <= prefix.length + suffix.length
  ) {
    return [];
  }
  const names = index.slice(prefix.length, -suffix.length).split('_');
  return names.every((name) => /^[A-Za-z][A-Za-z0-9]*$/.test(name))
    ? names
    : [];
}

function fromPrismaError(
  exception: Prisma.PrismaClientKnownRequestError,
): ErrorDescription {
  switch (exception.code) {
    case 'P2002': {
      const fields = uniqueFields(exception.meta);
      return {
        status: HttpStatus.CONFLICT,
        code: ErrorCode.ALREADY_EXISTS,
        message: 'Já existe um registro com esses dados.',
        details: fields.length
          ? {
              fields: Object.fromEntries(
                fields.map((field) => [
                  field,
                  ['Já existe um registro com este valor.'],
                ]),
              ),
            }
          : null,
        unexpected: false,
      };
    }
    case 'P2025':
      return plain(HttpStatus.NOT_FOUND, 'Registro não encontrado.');
    case 'P2003':
      return plain(
        HttpStatus.CONFLICT,
        'Um registro ligado a este não existe ou não pode mudar.',
      );
    case 'P2000':
      return plain(
        HttpStatus.BAD_REQUEST,
        'Um dos valores passou do tamanho máximo.',
      );
    case 'P2020':
      return plain(
        HttpStatus.BAD_REQUEST,
        'Um dos valores está fora do limite permitido.',
      );
    default:
      return plain(HttpStatus.INTERNAL_SERVER_ERROR);
  }
}
