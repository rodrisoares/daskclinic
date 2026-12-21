import type { NestApplicationOptions } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { AppModule } from './app.module';
import { registerRequestContext } from './common/context/request-context.plugin';

/** Prefixo de todas as rotas da API: `/api/...`. */
export const API_PREFIX = 'api';

/**
 * Ajustes comuns a toda instância da API. Fica separado de `createApp` para
 * que os testes montem a aplicação com módulos próprios e recebam os mesmos
 * ajustes.
 */
export function configureApp(app: NestFastifyApplication): void {
  app.setGlobalPrefix(API_PREFIX);
  // O contexto do RLS nasce em toda requisição, antes dos guards.
  registerRequestContext(app);
}

/** Cria a API sobre o Fastify, já configurada, sem abrir a porta. */
export async function createApp(
  options: NestApplicationOptions = {},
): Promise<NestFastifyApplication> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter(),
    options,
  );
  configureApp(app);
  return app;
}
