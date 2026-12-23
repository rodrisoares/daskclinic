import helmet from '@fastify/helmet';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { corsOrigins } from '../../config/cors-origins';
import { REQUEST_ID_HEADER } from '../logging/request-id';

type Env = Record<string, string | undefined>;

/** Por quanto tempo o navegador guarda a resposta do preflight. */
const PREFLIGHT_MAX_AGE_SECONDS = 600;
/**
 * Rotas que qualquer site lê, sem cookie: só dados públicos, como os preços do
 * site de vendas. O resto da API só atende o front.
 */
const OPEN_TO_ANY_SITE: ReadonlySet<string> = new Set(['/api/prices']);
const YEAR_SECONDS = 31_536_000;

/**
 * Os cabeçalhos de segurança de toda resposta da API. A API só serve dados, e
 * nunca uma página: a CSP dela não deixa carregar nada, nem abrir a resposta
 * dentro de outra página. A CSP do front fica no servidor do front.
 */
export function registerSecurityHeaders(
  app: NestFastifyApplication,
  env: Env = process.env,
): void {
  // O tipo do helmet é o do Fastify da raiz, e não o do Fastify do Nest.
  const plugin = helmet as unknown as Parameters<typeof app.register>[0];
  void app.register(plugin, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    xFrameOptions: { action: 'deny' },
    // O front fica em outra porta (e, na hospedagem, em outro subdomínio) do
    // mesmo site. O `same-origin` bloquearia uma imagem da API na tela.
    crossOriginResourcePolicy: { policy: 'same-site' },
    // Só em produção, que é onde há HTTPS.
    strictTransportSecurity:
      env.NODE_ENV?.trim() === 'production'
        ? { maxAge: YEAR_SECONDS, includeSubDomains: true }
        : false,
  });
}

/**
 * O CORS, com a lista fechada do `CORS_ORIGIN`. Uma origem de fora recebe a
 * resposta sem a liberação, e o navegador não a entrega à página. Um
 * cabeçalho novo que o front passe a enviar entra no `allowedHeaders`.
 */
export function registerCors(
  app: NestFastifyApplication,
  env: Env = process.env,
): void {
  const front = {
    origin: corsOrigins(env),
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'X-Request-Id', 'X-CSRF-Token', 'X-Idle'],
    // O que o front lê de uma resposta: o ID do erro e a espera do 429.
    exposedHeaders: [REQUEST_ID_HEADER, 'retry-after'],
    // Sem isto, um OPTIONS incompleto sairia em texto, fora do formato comum.
    strictPreflight: false,
    maxAge: PREFLIGHT_MAX_AGE_SECONDS,
  };
  const anySite = {
    ...front,
    origin: '*',
    credentials: false,
    methods: ['GET', 'HEAD'],
  };
  app.enableCors({
    delegator: (request, done) => {
      const [path] = request.url.split('?');
      done(null, OPEN_TO_ANY_SITE.has(path) ? anySite : front);
    },
  });
}
