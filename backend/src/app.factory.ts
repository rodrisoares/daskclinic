import type { NestApplicationOptions, Type } from '@nestjs/common';
import fastifyCookie from '@fastify/cookie';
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
import {
  registerCors,
  registerSecurityHeaders,
} from './common/security/security-headers';
import { registerImageParser } from './common/images/image-upload';
import { createValidationPipe } from './common/validation/validation-pipe';
import { trustedProxies } from './config/trust-proxy';
import { registerCspReportParser } from './modules/csp-report/csp-report.parser';
import { ErrorLogService } from './modules/error-log/error-log.service';
import { registerGeneralRateLimit } from './modules/rate-limit/general-rate-limit';
import { RateLimitService } from './modules/rate-limit/rate-limit.service';

/** Prefixo de todas as rotas da API: `/api/...`. */
export const API_PREFIX = 'api';

/**
 * Tempo máximo para receber um pedido inteiro. Corta quem manda os dados
 * devagar só para segurar a conexão. Não limita a resposta.
 */
export const REQUEST_RECEIVE_TIMEOUT_MS = 120_000;

/**
 * O adaptador do Fastify com as opções da API: o ID de cada requisição vem
 * do `genRequestId()` (o Fastify não lê o cabeçalho sozinho), e os erros que
 * o Fastify responde antes do Nest (endereço com caracteres inválidos) saem
 * no formato comum. O IP da pessoa só vem do `X-Forwarded-For` quando quem
 * conecta é um proxy do `TRUST_PROXY`.
 */
export function createFastifyAdapter(): FastifyAdapter {
  return new FastifyAdapter({
    genReqId: genRequestId,
    requestIdHeader: false,
    trustProxy: trustedProxies(),
    requestTimeout: REQUEST_RECEIVE_TIMEOUT_MS,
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
  registerSecurityHeaders(app);
  registerCors(app);
  registerCookies(app);
  // Depois dos cabeçalhos, para o 429 sair com eles.
  const rateLimit = optionalService(app, RateLimitService);
  if (rateLimit) registerGeneralRateLimit(app, rateLimit);
  registerCspReportParser(app);
  registerImageParser(app);
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(
    new ApiExceptionFilter(optionalService(app, ErrorLogService)),
  );
}

/** Lê e grava os cookies da sessão. */
function registerCookies(app: NestFastifyApplication): void {
  // Os tipos do Fastify do Nest não batem com os da raiz.
  void app
    .getHttpAdapter()
    .getInstance()
    .register(fastifyCookie as unknown as Parameters<typeof app.register>[0]);
}

/** Um serviço, quando o módulo dele está na aplicação. */
function optionalService<T>(
  app: NestFastifyApplication,
  service: Type<T>,
): T | undefined {
  try {
    return app.get(service, { strict: false });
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
    // O corpo cru confere a assinatura dos avisos do Resend.
    { bufferLogs: true, rawBody: true, ...options },
  );
  // O log do Nest (subida, erros) passa pelo mesmo pino das requisições.
  app.useLogger(app.get(PinoLogger));
  configureApp(app);
  return app;
}
