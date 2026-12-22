import {
  Injectable,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { type Prisma, PrismaClient } from '@prisma/client';
import { appRoleProblem, type RoleFlags } from '../database/app-role';
import {
  type ConnectionTarget,
  connectionTarget,
  describeConnectionError,
} from '../database/connection-error';
import { parseDatabaseUrl, withUtcSession } from '../database/database-url';
import { createRlsClient } from './rls-client';

/** Teto de conexões do pool sem `DATABASE_POOL_MAX`. */
export const DEFAULT_POOL_MAX = 10;
/** Conexões que o pool mantém abertas mesmo paradas. */
export const POOL_MIN = 2;
/** Conexão parada, acima do mínimo, fecha depois disto. */
export const POOL_IDLE_TIMEOUT_MS = 60_000;
/** Espera máxima por uma conexão livre do pool: com ele cheio, falha em 10 s. */
export const POOL_CONNECTION_TIMEOUT_MS = 10_000;
/**
 * Espera por uma conexão para começar uma transação (o padrão do Prisma é
 * 2 s). Com o RLS, quase toda consulta vira uma transação curta.
 */
export const TRANSACTION_MAX_WAIT_MS = 5_000;
/**
 * Teto de cada comando SQL da API, mudável por
 * `DATABASE_STATEMENT_TIMEOUT_MS`. Sem ele, uma consulta que o front já
 * abandonou seguiria no banco segurando a conexão. As migrations usam a
 * DIRECT_URL e não entram nele.
 */
export const DEFAULT_STATEMENT_TIMEOUT_MS = 30_000;

/**
 * Os campos secretos da conta, que não saem em consulta nenhuma, nem quando a
 * conta vem dentro de outro registro. Quem confere a senha pede o campo por
 * nome, no `select`.
 */
export const OMITTED_FIELDS = {
  user: { passwordHash: true, passwordResetTokenHash: true },
} as const;

type ClientOptions = Prisma.PrismaClientOptions & {
  omit: typeof OMITTED_FIELDS;
};

type Env = Record<string, string | undefined>;

function positiveInteger(value: string | undefined): number | undefined {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

export function statementTimeoutMs(env: Env = process.env): number {
  return (
    positiveInteger(env.DATABASE_STATEMENT_TIMEOUT_MS) ??
    DEFAULT_STATEMENT_TIMEOUT_MS
  );
}

/** Opções do pool do `pg` usado pelo Prisma. */
export function poolOptions(env: Env = process.env): {
  max: number;
  min: number;
  idleTimeoutMillis: number;
  connectionTimeoutMillis: number;
  statement_timeout: number;
} {
  const max = positiveInteger(env.DATABASE_POOL_MAX) ?? DEFAULT_POOL_MAX;
  return {
    max,
    min: Math.min(POOL_MIN, max),
    idleTimeoutMillis: POOL_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: POOL_CONNECTION_TIMEOUT_MS,
    statement_timeout: statementTimeoutMs(env),
  };
}

/**
 * A URL de conexão da API, conferida antes de conectar. Sem ela, ou com um
 * texto que não é URL do Postgres, a API não sobe.
 */
export function requireDatabaseUrl(env: Env = process.env): string {
  const url = env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      'DATABASE_URL não definida. Copie o backend/.env.example para backend/.env e preencha as senhas.',
    );
  }
  parseDatabaseUrl(url, 'DATABASE_URL');
  return url;
}

/**
 * Acesso ao banco pela DATABASE_URL, com o papel da API. Na subida, confere a
 * conexão e o papel: a API não sobe se o banco não responder ou se o papel
 * passar por cima do RLS (superusuário ou BYPASSRLS).
 *
 * Quem injeta o `PrismaService` recebe o cliente pelo proxy do RLS
 * (`rls-client.ts`): cada consulta grava antes os GUCs do contexto, e uma
 * consulta sem contexto é recusada. Os métodos desta classe rodam no cliente
 * original, sem o proxy, porque a conferência da subida acontece fora de
 * qualquer contexto.
 */
@Injectable()
export class PrismaService
  extends PrismaClient<ClientOptions>
  implements OnModuleInit, OnApplicationShutdown
{
  /** Usuário, host, porta e banco da URL, para as mensagens. Sem a senha. */
  private readonly target: ConnectionTarget;

  constructor() {
    const url = requireDatabaseUrl();
    super({
      adapter: new PrismaPg({
        connectionString: withUtcSession(url),
        ...poolOptions(),
      }),
      omit: OMITTED_FIELDS,
      transactionOptions: { maxWait: TRANSACTION_MAX_WAIT_MS },
    });
    this.target = connectionTarget(new URL(url));
    return createRlsClient(this);
  }

  async onModuleInit(): Promise<void> {
    await this.checkAppRole();
  }

  /** Recusa a conexão sem banco ou com um papel que ignora o RLS. */
  async checkAppRole(): Promise<void> {
    let rows: RoleFlags[];
    try {
      rows = await this.$queryRaw<RoleFlags[]>`
        SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`;
    } catch (err: unknown) {
      throw new Error(
        `Sem conexão com o banco pela DATABASE_URL: ${describeConnectionError(err, this.target)}`,
        { cause: err },
      );
    }
    const problem = appRoleProblem(rows[0]);
    if (problem) {
      throw new Error(`A API não sobe sem o RLS: ${problem}`);
    }
  }

  /** Fecha as conexões quando a API desliga. */
  async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
  }
}
