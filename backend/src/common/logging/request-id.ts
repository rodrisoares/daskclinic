import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

/** Cabeçalho do ID da requisição, na entrada e na resposta. */
export const REQUEST_ID_HEADER = 'x-request-id';

/** Só o que é seguro no log e num cabeçalho: até 64 letras, dígitos, `.`, `_` e `-`. */
const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * O ID de cada requisição: o `X-Request-Id` que chega (do proxy ou do
 * cliente), quando é seguro; senão, um UUID novo. É o `request.id` do
 * Fastify, que vai em cada linha do log da requisição, na resposta de erro e
 * no registro de erros.
 */
export function genRequestId(req: IncomingMessage): string {
  const incoming = req.headers[REQUEST_ID_HEADER];
  const value = Array.isArray(incoming) ? incoming[0] : incoming;
  return value && SAFE_REQUEST_ID.test(value) ? value : randomUUID();
}

/**
 * Devolve o ID em toda resposta, inclusive nos erros e nos 404: o cabeçalho
 * entra no primeiro gancho, antes de qualquer rota.
 */
export function registerRequestIdHeader(app: NestFastifyApplication): void {
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', (request, reply, done) => {
      reply.header(REQUEST_ID_HEADER, request.id);
      done();
    });
}

/** O ID da requisição, para a resposta de erro e o registro de erros. */
export function requestIdOf(
  request: { id?: unknown } | undefined,
): string | undefined {
  const id = request?.id;
  return typeof id === 'string' && id.length > 0 ? id : undefined;
}
