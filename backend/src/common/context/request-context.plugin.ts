import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { runInRequestContext } from './request-context';

/**
 * Abre o contexto do RLS em toda requisição, no primeiro gancho do Fastify
 * (`onRequest`), antes dos guards do Nest. O contexto nasce vazio (o banco
 * nega) e o guard de login grava quem pede com o `setRequestIdentity()`.
 *
 * O resto da requisição roda dentro dele: os outros ganchos, os guards, os
 * interceptors e a rota. A leitura do corpo, que acontece em eventos do
 * socket, também volta ao contexto, porque o Fastify 5 a embrulha num
 * `AsyncResource` próprio. O teste com corpo grande pela rede confere isso.
 *
 * Recebe a aplicação do Nest, e não o Fastify da raiz do projeto: o adaptador
 * do Nest traz a versão dele do Fastify.
 */
export function registerRequestContext(app: NestFastifyApplication): void {
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', (_request, _reply, done) => {
      runInRequestContext(() => done());
    });
}
