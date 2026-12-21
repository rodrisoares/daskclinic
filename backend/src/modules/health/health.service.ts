import { Injectable, Logger } from '@nestjs/common';
import { runAsSystem } from '../../common/context/request-context';
import { PrismaService } from '../../prisma/prisma.service';

/** Resposta do banco guardada por alguns segundos: a saúde é consultada o tempo todo. */
export const DB_CHECK_CACHE_MS = 3_000;
/** Banco que demora mais que isto para responder conta como fora. */
export const DB_CHECK_TIMEOUT_MS = 2_000;
/** Teto do heap quando o `.env` não define `HEALTH_HEAP_LIMIT_MB`. */
export const DEFAULT_HEAP_LIMIT_MB = 1024;

const MB = 1024 * 1024;

export type CheckStatus = 'up' | 'down';

/** A situação da API, sem números: a rota é pública. */
export interface HealthReport {
  status: 'ok' | 'error';
  checks: {
    database: { status: CheckStatus };
    memory: { status: CheckStatus };
  };
}

type Env = Record<string, string | undefined>;

/** O teto do heap, em MB (`HEALTH_HEAP_LIMIT_MB`, conferido no `validateEnv`). */
export function heapLimitMb(env: Env = process.env): number {
  const mb = Number(env.HEALTH_HEAP_LIMIT_MB);
  return Number.isInteger(mb) && mb > 0 ? mb : DEFAULT_HEAP_LIMIT_MB;
}

/**
 * A saúde da API: o banco responde, e o heap está abaixo do teto. A consulta
 * ao banco é uma por vez, mesmo com vários pedidos juntos, e o resultado vale
 * alguns segundos. A troca de situação do banco vai para o log.
 */
@Injectable()
export class HealthService {
  private readonly logger = new Logger('Saúde');
  private cached: { at: number; status: CheckStatus } | null = null;
  private inflight: Promise<CheckStatus> | null = null;
  private lastDatabase: CheckStatus = 'up';

  constructor(private readonly prisma: PrismaService) {}

  /** O banco responde? */
  database(): Promise<CheckStatus> {
    if (this.cached && Date.now() - this.cached.at < DB_CHECK_CACHE_MS) {
      return Promise.resolve(this.cached.status);
    }
    this.inflight ??= this.checkDatabase().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  /** O heap em uso está abaixo do teto? */
  memory(heapUsedBytes: number = process.memoryUsage().heapUsed): CheckStatus {
    return heapUsedBytes <= heapLimitMb() * MB ? 'up' : 'down';
  }

  async report(): Promise<HealthReport> {
    const database = await this.database();
    const memory = this.memory();
    return {
      status: database === 'up' && memory === 'up' ? 'ok' : 'error',
      checks: { database: { status: database }, memory: { status: memory } },
    };
  }

  private async checkDatabase(): Promise<CheckStatus> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<CheckStatus>((resolve) => {
      timer = setTimeout(() => resolve('down'), DB_CHECK_TIMEOUT_MS);
    });
    // Como o sistema: a conferência não depende de quem pede. A função
    // assíncrona pega também o erro lançado na hora, antes da promessa.
    const query = (async (): Promise<CheckStatus> => {
      await runAsSystem(() => this.prisma.$queryRaw`SELECT 1`);
      return 'up';
    })().catch((): CheckStatus => 'down');
    const status = await Promise.race([query, timeout]);
    clearTimeout(timer);
    this.cached = { at: Date.now(), status };
    this.noteChange(status);
    return status;
  }

  private noteChange(status: CheckStatus): void {
    if (status === this.lastDatabase) return;
    this.lastDatabase = status;
    if (status === 'down') {
      this.logger.warn(
        'O banco de dados não respondeu à conferência de saúde.',
      );
    } else {
      this.logger.log('O banco de dados voltou a responder.');
    }
  }
}
