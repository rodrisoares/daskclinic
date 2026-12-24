import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { currentRequestContext } from '../../common/context/request-context';
import { clientAddress } from './client-address';
import { type RateLimitRule, RateLimitService } from './rate-limit.service';

const RATE_LIMIT = 'rate-limit';

export interface RouteRateLimit extends RateLimitRule {
  /**
   * Quem conta: o IP (padrão) ou a pessoa logada. Sem login, a regra por
   * pessoa conta o IP.
   */
  by?: 'ip' | 'user';
  /** Separa o contador por um dado do pedido, como o e-mail do login. */
  extra?: (request: FastifyRequest) => string | undefined;
}

/**
 * O limite próprio de uma rota, ou de todas as rotas de um controller (que
 * então dividem o contador). Soma-se ao limite geral. Na rota, vale o dela no
 * lugar do que está no controller.
 */
export const RateLimit = (rule: RouteRateLimit) =>
  SetMetadata(RATE_LIMIT, rule);

/** Aplica o `@RateLimit()`. É global e não faz nada numa rota sem ele. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimit: RateLimitService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const rule = this.reflector.getAllAndOverride<RouteRateLimit | undefined>(
      RATE_LIMIT,
      [context.getHandler(), context.getClass()],
    );
    if (!rule) return true;
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const asking = currentRequestContext();
    // No acesso de suporte, conta quem está nele, e não a pessoa vista.
    const userId =
      rule.by === 'user'
        ? (asking?.support?.staffId ?? asking?.userId)
        : undefined;
    this.rateLimit.enforce(rule, {
      method: request.method,
      route: routeOf(request),
      subject: userId ? `user:${userId}` : ipSubject(request),
      extra: rule.extra?.(request),
    });
    return true;
  }
}

/** Rota de um pedido que não casou com nenhuma. */
export const UNKNOWN_ROUTE = '(rota desconhecida)';

/**
 * A rota como foi declarada. O caminho pedido fica de fora: ele pode trazer
 * um token, e cada endereço inventado abriria uma linha no registro.
 */
export function routeOf(request: { routeOptions?: { url?: string } }): string {
  return request.routeOptions?.url ?? UNKNOWN_ROUTE;
}

export function ipSubject(request: { ip?: string }): string {
  return `ip:${clientAddress(request.ip)}`;
}
