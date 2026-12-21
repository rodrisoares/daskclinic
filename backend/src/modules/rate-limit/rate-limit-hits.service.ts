import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { runAsSystem } from '../../common/context/request-context';
import { errorForLog } from '../../common/logging/error-for-log';
import { PrismaService } from '../../prisma/prisma.service';
import { hourStart } from '../error-log/error-log.service';

/** Uma recusa (429), como o limite a manda anotar. */
export interface RateLimitRefusal {
  /** O nome da regra que recusou. */
  rule: string;
  method: string;
  /** A rota como foi declarada (`/api/x/:id`), e não o caminho pedido. */
  route: string;
  /** Quem foi recusado: `ip:<endereço>` ou `user:<id>`. */
  subject: string;
}

interface PendingHit extends RateLimitRefusal {
  hour: Date;
  count: number;
  lastSeenAt: Date;
}

/** De quanto em quanto tempo as anotações vão para o banco. */
export const FLUSH_INTERVAL_MS = 30_000;
/** Teto de linhas na espera, para um ataque não encher a memória. */
export const MAX_PENDING = 5_000;
/** Linhas por comando SQL. */
const FLUSH_CHUNK = 500;

/** Tetos das colunas do `RateLimitHit`. */
const RULE_MAX = 40;
const METHOD_MAX = 8;
const ROUTE_MAX = 200;
const SUBJECT_MAX = 120;

/**
 * O registro das recusas por excesso de tentativas, uma linha por hora, regra,
 * rota e IP ou pessoa. As recusas somam na memória e vão para o banco a cada
 * 30 s e no desligamento: um ataque não vira uma gravação por pedido.
 */
@Injectable()
export class RateLimitHitsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RateLimitHitsService.name);
  private pending = new Map<string, PendingHit>();
  private timer?: NodeJS.Timeout;
  private flushing?: Promise<void>;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.flush(), FLUSH_INTERVAL_MS);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    // A gravação em andamento pode ter saído sem as últimas recusas.
    await this.flushing;
    await this.flush();
  }

  /** Anota uma recusa. Só mexe na memória. */
  note(refusal: RateLimitRefusal, now: Date = new Date()): void {
    this.add({
      rule: refusal.rule.slice(0, RULE_MAX),
      method: refusal.method.slice(0, METHOD_MAX),
      route: refusal.route.slice(0, ROUTE_MAX),
      subject: refusal.subject.slice(0, SUBJECT_MAX),
      hour: hourStart(now),
      count: 1,
      lastSeenAt: now,
    });
  }

  /**
   * Grava o que está na espera. Nunca lança: o que não foi gravado volta para
   * a espera e tenta de novo na próxima vez.
   */
  flush(): Promise<void> {
    this.flushing ??= this.write().finally(() => {
      this.flushing = undefined;
    });
    return this.flushing;
  }

  private add(hit: PendingHit): void {
    const key = [
      hit.hour.getTime(),
      hit.rule,
      hit.method,
      hit.route,
      hit.subject,
    ].join('|');
    const current = this.pending.get(key);
    if (current) {
      current.count += hit.count;
      if (hit.lastSeenAt > current.lastSeenAt) {
        current.lastSeenAt = hit.lastSeenAt;
      }
    } else if (this.pending.size < MAX_PENDING) {
      this.pending.set(key, { ...hit });
    }
  }

  private async write(): Promise<void> {
    const hits = [...this.pending.values()];
    this.pending = new Map();
    for (let i = 0; i < hits.length; i += FLUSH_CHUNK) {
      try {
        await this.upsert(hits.slice(i, i + FLUSH_CHUNK));
      } catch (err: unknown) {
        for (const hit of hits.slice(i)) this.add(hit);
        this.logger.warn(
          `Não foi possível gravar as recusas do limite de tentativas: ${errorForLog(err).message}`,
        );
        return;
      }
    }
  }

  private async upsert(hits: PendingHit[]): Promise<void> {
    const rows = hits.map(
      (h) =>
        Prisma.sql`(${h.hour}, ${h.rule}, ${h.method}, ${h.route}, ${h.subject}, ${h.count}, ${h.lastSeenAt})`,
    );
    // A tabela é do tipo T (sem RLS), mas o SQL cru sempre passa pelo proxy,
    // que pede um contexto.
    await runAsSystem(() =>
      this.prisma.$executeRaw(Prisma.sql`
        INSERT INTO "RateLimitHit"
          (hour, rule, method, route, subject, count, "lastSeenAt")
        VALUES ${Prisma.join(rows)}
        ON CONFLICT (hour, rule, method, route, subject) DO UPDATE SET
          count = "RateLimitHit".count + EXCLUDED.count,
          "lastSeenAt" = GREATEST("RateLimitHit"."lastSeenAt",
            EXCLUDED."lastSeenAt")
      `),
    );
  }
}
