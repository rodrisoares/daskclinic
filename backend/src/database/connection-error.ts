/**
 * Mensagens em português para as falhas de conexão com o PostgreSQL, vindas
 * do Prisma (pelo adaptador do `pg`) ou do `pg` direto.
 *
 * O texto do servidor não serve: o Postgres local responde na língua e na
 * codificação do sistema, e os acentos chegam quebrados. O Prisma também
 * esconde o motivo dentro de um texto genérico ("Invalid `prisma.$queryRaw()`
 * invocation"). Aqui o motivo sai do código do erro.
 */

import { APP_ROLE } from './app-role';

/** O destino da conexão, para a mensagem. Nunca leva a senha. */
export type ConnectionTarget = {
  user?: string;
  host?: string;
  port?: string;
  database?: string;
};

/** O destino a partir da URL de conexão, sem a senha. */
export function connectionTarget(url: URL): ConnectionTarget {
  return {
    user: safeDecode(url.username),
    host: url.hostname,
    port: url.port || '5432',
    database: safeDecode(url.pathname.replace(/^\//, '')),
  };
}

type Details = {
  code?: string;
  kind?: string;
  user?: string;
  host?: string;
  port?: string;
  database?: string;
  reason?: string;
};

const UNREACHABLE = new Set([
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ECONNRESET',
]);
const UNKNOWN_HOST = new Set(['ENOTFOUND', 'EAI_AGAIN']);

/** Explica a falha de conexão em português, com o destino da URL. */
export function describeConnectionError(
  err: unknown,
  target: ConnectionTarget = {},
): string {
  const d = details(err);
  const user = d.user ?? target.user ?? '?';
  const host = d.host ?? target.host ?? '?';
  const port = d.port ?? target.port ?? '5432';
  const database = d.database ?? target.database ?? '?';

  if (
    (d.code && UNREACHABLE.has(d.code)) ||
    d.kind === 'DatabaseNotReachable'
  ) {
    return `o Postgres não respondeu em ${host}:${port}. Confira se o serviço está no ar e o host e a porta da URL.`;
  }
  if (d.code && UNKNOWN_HOST.has(d.code)) {
    return `o servidor "${host}" não foi encontrado. Confira o host da URL.`;
  }
  if (d.code === '28P01' || d.kind === 'AuthenticationFailed') {
    const hint =
      user === APP_ROLE
        ? ' Depois de trocar a senha da DATABASE_URL, rode o npm run db:role.'
        : '';
    return `senha recusada para o papel "${user}". Confira a senha da URL.${hint}`;
  }
  if (d.code === '28000') {
    return `o papel "${user}" não pode entrar no Postgres. Confira se ele existe e tem LOGIN (npm run db:role).`;
  }
  if (d.code === '3D000' || d.kind === 'DatabaseDoesNotExist') {
    return `o banco "${database}" não existe. Confira o nome do banco na URL.`;
  }
  if (d.code === '42501' || d.kind === 'DatabaseAccessDenied') {
    return `o papel "${user}" não tem permissão para entrar no banco "${database}". Rode o npm run db:role.`;
  }
  if (d.code === '53300' || d.kind === 'TooManyConnections') {
    return 'o Postgres recusou a conexão por excesso de conexões abertas.';
  }
  if (d.kind === 'SocketTimeout') {
    return 'o Postgres demorou demais para responder.';
  }
  if (d.kind === 'TlsConnectionError') {
    return `falha na conexão segura (TLS)${d.reason ? `: ${d.reason}` : ''}.`;
  }
  return fallbackMessage(err, d.code);
}

/** Junta o código e os dados do erro, do Prisma ou do `pg`. */
function details(err: unknown): Details {
  if (!isRecord(err)) return {};
  const d: Details = { code: stringOf(err.code) };
  // Prisma: P2010 com o motivo em meta.driverAdapterError.cause.
  const cause = pick(err, ['meta', 'driverAdapterError', 'cause']);
  if (isRecord(cause)) {
    d.kind = stringOf(cause.kind);
    d.code = stringOf(cause.originalCode) ?? d.code;
    d.user = stringOf(cause.user);
    d.host = stringOf(cause.host);
    d.port =
      typeof cause.port === 'number' || typeof cause.port === 'string'
        ? String(cause.port)
        : undefined;
    d.database = stringOf(cause.db);
    d.reason = stringOf(cause.reason);
  }
  return d;
}

/** O motivo original, sem o texto genérico do Prisma. */
function fallbackMessage(err: unknown, code: string | undefined): string {
  const raw = err instanceof Error ? err.message : String(err);
  const text = raw
    .replace(/Invalid `[^`]*` invocation:/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (text) return text;
  return `falha sem descrição${code ? ` (código ${code})` : ''}.`;
}

function pick(value: unknown, path: string[]): unknown {
  let current = value;
  for (const key of path) {
    if (!isRecord(current)) return undefined;
    current = current[key];
  }
  return current;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function stringOf(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
