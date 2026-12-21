import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  Logger,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ErrorLogService } from '../../modules/error-log/error-log.service';
import { currentRequestContext } from '../context/request-context';
import { errorForLog } from '../logging/error-for-log';
import { urlForLog } from '../logging/logger-options';
import { REQUEST_ID_HEADER, requestIdOf } from '../logging/request-id';
import { type ErrorDescription, describeException } from './describe-exception';
import type { ErrorCode } from './error-codes';

/** O corpo de toda resposta de erro da API. */
export interface ErrorResponseBody {
  error: { code: ErrorCode; message: string; details: unknown };
  statusCode: number;
  /** O caminho pedido, sem a query string. */
  path: string;
  /** Quando o erro aconteceu, em ISO 8601 (UTC). */
  timestamp: string;
  /** O mesmo `X-Request-Id` da resposta e do log. */
  requestId: string | null;
}

/**
 * O filtro de erros da API: toda exceção, de qualquer origem (as recusas da
 * API, o Nest, o Fastify, o Prisma e as falhas inesperadas), sai no mesmo
 * formato, com código, mensagem em português e horário. As falhas
 * inesperadas (5xx) vão para o log e para o registro de erros, sem dados
 * pessoais; a resposta não leva o detalhe técnico.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Erros');

  constructor(
    private readonly errorLog?: Pick<ErrorLogService, 'record'>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const reply = http.getResponse<FastifyReply>();
    const request = http.getRequest<FastifyRequest>();
    const described = describeException(exception);
    const path = urlForLog(request.url);
    const requestId = requestIdOf(request);

    if (described.unexpected) {
      const safe = errorForLog(exception);
      this.logger.error(
        `${request.method} ${path} → ${described.status}: ${safe.message}`,
        safe.stack,
      );
      const context = currentRequestContext();
      void this.errorLog?.record({
        method: request.method,
        endpoint: path,
        statusCode: described.status,
        message: safe.message,
        stack: safe.stack,
        userId: context?.userId,
        clinicId: context?.clinicId,
        requestId,
      });
    }

    // A resposta já saiu (um fluxo cortado no meio): só fica o registro.
    if (reply.sent) return;

    const retryAfter = retryAfterSeconds(described);
    if (retryAfter) reply.header('retry-after', String(retryAfter));
    void reply
      .status(described.status)
      .send(errorResponseBody(described, request, this.now()));
  }
}

/** A espera de um 429, para o cabeçalho `Retry-After`. */
function retryAfterSeconds(described: ErrorDescription): number | undefined {
  const details = described.details as { retryInSeconds?: unknown } | null;
  const seconds = details?.retryInSeconds;
  return described.status === 429 && typeof seconds === 'number'
    ? seconds
    : undefined;
}

/** O corpo da resposta de um erro já descrito. */
export function errorResponseBody(
  described: ErrorDescription,
  request: { url: string; id?: unknown },
  at: Date,
): ErrorResponseBody {
  return {
    error: {
      code: described.code,
      message: described.message,
      details: described.details ?? null,
    },
    statusCode: described.status,
    path: urlForLog(request.url),
    timestamp: at.toISOString(),
    requestId: requestIdOf(request) ?? null,
  };
}

/** O pedido, como o Fastify o entrega antes das rotas. */
export interface FrameworkRequest {
  url: string;
  id: string;
}

/**
 * A resposta, só com o que o envio do erro usa. É estrutural, e não a
 * `FastifyReply`: o Fastify do Nest e o da raiz têm tipos diferentes.
 */
export interface FrameworkReply {
  header(name: string, value: string): unknown;
  status(code: number): { send(payload: unknown): unknown };
}

/**
 * Os erros que o Fastify responde antes do Nest e dos ganchos (o endereço
 * com um código `%` inválido), no formato comum, com o `X-Request-Id`.
 */
export function sendFrameworkError(
  error: unknown,
  request: FrameworkRequest,
  reply: FrameworkReply,
): void {
  const described = describeException(error);
  const requestId = requestIdOf(request);
  if (requestId) reply.header(REQUEST_ID_HEADER, requestId);
  void reply
    .status(described.status)
    .send(errorResponseBody(described, request, new Date()));
}
