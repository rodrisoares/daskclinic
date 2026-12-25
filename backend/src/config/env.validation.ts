import { uploadsRootProblem } from '../modules/storage/uploads-root';
import { requireDatabaseUrl } from '../prisma/prisma.service';
import { corsOrigins } from './cors-origins';
import { authConfigProblems } from './auth-config';
import { resolvePort } from './port';
import { timeZoneProblem } from './timezone';
import { trustedProxies } from './trust-proxy';

type Env = Record<string, string | undefined>;

/** Ambientes aceitos em `NODE_ENV`. Vazio vale como desenvolvimento. */
export const NODE_ENVS = ['development', 'test', 'production'] as const;
export type NodeEnv = (typeof NODE_ENVS)[number];

/** Níveis do log (`LOG_LEVEL`), os do pino. */
export const LOG_LEVELS = [
  'fatal',
  'error',
  'warn',
  'info',
  'debug',
  'trace',
  'silent',
] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

/** Variáveis opcionais que, quando aparecem, precisam ser inteiros positivos. */
const POSITIVE_INT_VARS = [
  'DATABASE_POOL_MAX',
  'DATABASE_STATEMENT_TIMEOUT_MS',
  'HEALTH_HEAP_LIMIT_MB',
  'RATE_LIMIT_PER_MINUTE',
] as const;

/** Teto do `APP_VERSION`, o mesmo da coluna de versão do registro de erros. */
export const APP_VERSION_MAX = 40;

/** A configuração da API, já conferida. */
export interface AppConfig {
  port: number;
  nodeEnv: NodeEnv;
}

function filled(env: Env, key: string): string | undefined {
  const value = env[key]?.trim();
  return value ? value : undefined;
}

function oneOf<T extends string>(
  list: readonly T[],
  value: string,
): value is T {
  return (list as readonly string[]).includes(value);
}

/**
 * Confere o ambiente da API na subida e devolve a configuração. Junta todos os
 * problemas e recusa a subida com a lista inteira, para que um `.env` errado
 * seja acertado de uma vez, e não um erro por tentativa. As mensagens não
 * repetem URLs nem senhas.
 */
export function validateEnv(env: Env = process.env): AppConfig {
  const problems: string[] = [];

  let port = 0;
  try {
    port = resolvePort(env.PORT);
  } catch (err: unknown) {
    problems.push(err instanceof Error ? err.message : String(err));
  }

  for (const check of [requireDatabaseUrl, corsOrigins, trustedProxies]) {
    try {
      check(env);
    } catch (err: unknown) {
      problems.push(err instanceof Error ? err.message : String(err));
    }
  }

  const nodeEnv = filled(env, 'NODE_ENV') ?? 'development';
  if (!oneOf(NODE_ENVS, nodeEnv)) {
    problems.push(
      `NODE_ENV inválida: "${nodeEnv}". Use ${NODE_ENVS.join(', ')} ou deixe vazia.`,
    );
  }

  const logLevel = filled(env, 'LOG_LEVEL');
  if (logLevel !== undefined && !oneOf(LOG_LEVELS, logLevel)) {
    problems.push(
      `LOG_LEVEL inválida: "${logLevel}". Use ${LOG_LEVELS.join(', ')} ou deixe vazia.`,
    );
  }

  for (const key of POSITIVE_INT_VARS) {
    const value = filled(env, key);
    if (value !== undefined && !(/^\d+$/.test(value) && Number(value) > 0)) {
      problems.push(
        `${key} inválida: "${value}". Use um número inteiro maior que zero ou deixe vazia.`,
      );
    }
  }

  const version = filled(env, 'APP_VERSION');
  if (version !== undefined && version.length > APP_VERSION_MAX) {
    problems.push(
      `APP_VERSION passa de ${APP_VERSION_MAX} caracteres. Use a tag ou o hash curto da versão.`,
    );
  }

  problems.push(...authConfigProblems(env));

  const uploads = uploadsRootProblem(env);
  if (uploads) problems.push(uploads);

  const tz = timeZoneProblem(env);
  if (tz) problems.push(tz);

  if (problems.length > 0) {
    throw new Error(
      `Configuração inválida no ambiente da API (backend/.env):\n - ${problems.join('\n - ')}`,
    );
  }
  return { port, nodeEnv: nodeEnv as NodeEnv };
}
