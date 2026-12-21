import type { NestApplicationOptions } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Logger as PinoLogger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { registerRequestContext } from './common/context/request-context.plugin';
import {
  ApiExceptionFilter,
  type FrameworkReply,
  type FrameworkRequest,
  sendFrameworkError,
} from './common/errors/api-exception.filter';
import {
  genRequestId,
  registerRequestIdHeader,
} from './common/logging/request-id';
import { createValidationPipe } from './common/validation/validation-pipe';
import { ErrorLogService } from './modules/error-log/error-log.service';

/** Prefixo de todas as rotas da API: `/api/...`. */
export const API_PREFIX = 'api';

/**
 * O adaptador do Fastify com as opções da API: o ID de cada requisição vem
 * do `genRequestId()` (o Fastify não lê o cabeçalho sozinho), e os erros que
 * o Fastify responde antes do Nest (endereço com caracteres inválidos) saem
 * no formato comum.
 */
export function createFastifyAdapter(): FastifyAdapter {
  return new FastifyAdapter({
    genReqId: genRequestId,
    requestIdHeader: false,
    // Os tipos do Fastify do Nest não batem com os da raiz: o erro, o pedido
    // e a resposta entram como `unknown` e são lidos pela forma.
    frameworkErrors: (error: unknown, request: unknown, reply: unknown) => {
      sendFrameworkError(
        error,
        request as FrameworkRequest,
        reply as FrameworkReply,
      );
    },
  });
}

/**
 * Ajustes comuns a toda instância da API. Fica separado de `createApp` para
 * que os testes montem a aplicação com módulos próprios e recebam os mesmos
 * ajustes.
 */
export function configureApp(app: NestFastifyApplication): void {
  app.setGlobalPrefix(API_PREFIX);
  // O `X-Request-Id` volta em toda resposta, inclusive nos erros.
  registerRequestIdHeader(app);
  // O contexto do RLS nasce em toda requisição, antes dos guards.
  registerRequestContext(app);
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new ApiExceptionFilter(optionalErrorLog(app)));
}

/** O registro de erros, quando o módulo dele está na aplicação. */
function optionalErrorLog(
  app: NestFastifyApplication,
): ErrorLogService | undefined {
  try {
    return app.get(ErrorLogService, { strict: false });
  } catch {
    return undefined;
  }
}

/** Cria a API sobre o Fastify, já configurada, sem abrir a porta. */
export async function createApp(
  options: NestApplicationOptions = {},
): Promise<NestFastifyApplication> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    createFastifyAdapter(),
    { bufferLogs: true, ...options },
  );
  // O log do Nest (subida, erros) passa pelo mesmo pino das requisições.
  app.useLogger(app.get(PinoLogger));
  configureApp(app);
  return app;
}
