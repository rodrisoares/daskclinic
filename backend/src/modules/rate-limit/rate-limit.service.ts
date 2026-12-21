import { Injectable } from '@nestjs/common';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode, messageFromStatus } from '../../common/errors/error-codes';
import { FixedWindowCounter } from './fixed-window';
import { RateLimitHitsService } from './rate-limit-hits.service';

/** Um limite: até `limit` pedidos a cada `windowSeconds`. */
export interface RateLimitRule {
  /** Nome curto da regra, que separa os contadores e vai para o registro. */
  name: string;
  limit: number;
  windowSeconds: number;
}

/** O pedido que conta no limite. */
export interface RateLimitTarget {
  method: string;
  route: string;
  /** Quem pede: `ip:<endereço>` ou `user:<id>`. */
  subject: string;
  /**
   * Separa ainda mais o contador (o e-mail do login). Fica só na memória, e
   * não vai para o registro.
   */
  extra?: string;
}

const PRUNE_EVERY_MS = 60_000;

/** O limite de tentativas: conta na memória, recusa com 429 e anota a recusa. */
@Injectable()
export class RateLimitService {
  private readonly counter = new FixedWindowCounter();
  private nextPrune = 0;

  constructor(private readonly hits: RateLimitHitsService) {}

  /**
   * Conta um pedido e o recusa com 429 (`RATE_LIMITED`) quando passa do
   * limite, com a espera em `details.retryInSeconds` e no `Retry-After`.
   */
  enforce(
    rule: RateLimitRule,
    target: RateLimitTarget,
    now: number = Date.now(),
  ): void {
    if (now >= this.nextPrune) {
      this.counter.prune(now);
      this.nextPrune = now + PRUNE_EVERY_MS;
    }
    const window = this.counter.hit(
      keyOf(rule, target),
      rule.windowSeconds * 1000,
      now,
    );
    if (window.count <= rule.limit) return;

    this.hits.note(
      {
        rule: rule.name,
        method: target.method,
        route: target.route,
        subject: target.subject,
      },
      new Date(now),
    );
    throw new DomainException({
      code: ErrorCode.RATE_LIMITED,
      message: messageFromStatus(429),
      details: {
        retryInSeconds: Math.max(1, Math.ceil((window.resetAt - now) / 1000)),
      },
    });
  }

  /** Zera o contador de alguém numa regra. */
  reset(
    rule: RateLimitRule,
    target: Pick<RateLimitTarget, 'subject' | 'extra'>,
  ): void {
    this.counter.reset(keyOf(rule, target));
  }
}

function keyOf(
  rule: RateLimitRule,
  target: Pick<RateLimitTarget, 'subject' | 'extra'>,
): string {
  return JSON.stringify([rule.name, target.subject, target.extra ?? '']);
}
