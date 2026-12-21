import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { ipSubject, routeOf } from './rate-limit.guard';
import type { RateLimitRule, RateLimitService } from './rate-limit.service';

type Env = Record<string, string | undefined>;

/**
 * Pedidos por minuto de cada IP, somando todas as rotas. Uma clínica inteira
 * costuma sair pelo mesmo IP, por isso a folga.
 */
export const DEFAULT_RATE_LIMIT_PER_MINUTE = 300;

/**
 * Rotas fora do limite: a hospedagem e o front as consultam o tempo todo, e
 * um 429 pareceria uma queda.
 */
const EXEMPT_ROUTES: ReadonlySet<string> = new Set([
  '/api/health',
  '/api/health/live',
  '/api/ping',
]);

export function generalRule(env: Env = process.env): RateLimitRule {
  return {
    name: 'geral',
    limit:
      Number(env.RATE_LIMIT_PER_MINUTE?.trim()) ||
      DEFAULT_RATE_LIMIT_PER_MINUTE,
    windowSeconds: 60,
  };
}

/**
 * O limite geral, num gancho do Fastify, e não num guard: assim ele vale
 * também para os endereços que não existem e recusa antes de ler o corpo.
 *
 * Entra como plugin, na fila do Fastify depois do helmet, para o 429 sair com
 * os cabeçalhos de segurança. O `skip-override` põe o gancho na aplicação
 * toda, e não só dentro do plugin.
 */
export function registerGeneralRateLimit(
  app: NestFastifyApplication,
  rateLimit: RateLimitService,
  env: Env = process.env,
): void {
  const rule = generalRule(env);
  const fastify = app.getHttpAdapter().getInstance();
  const plugin = (
    instance: typeof fastify,
    _options: unknown,
    done: () => void,
  ) => {
    instance.addHook('onRequest', (request, _reply, next) => {
      const route = routeOf(request);
      if (EXEMPT_ROUTES.has(route)) return next();
      try {
        rateLimit.enforce(rule, {
          method: request.method,
          route,
          subject: ipSubject(request),
        });
      } catch (err: unknown) {
        return next(err as Error);
      }
      next();
    });
    done();
  };
  void fastify.register(
    Object.assign(plugin, { [Symbol.for('skip-override')]: true }),
  );
}
