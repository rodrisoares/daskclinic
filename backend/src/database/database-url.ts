/** Porta padrão do PostgreSQL, quando a URL não traz uma. */
const DEFAULT_PG_PORT = '5432';

/**
 * Lê uma URL de conexão do PostgreSQL. As mensagens de erro nunca repetem a
 * URL, porque ela traz a senha.
 */
export function parseDatabaseUrl(value: string, variable: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(
      `${variable} não é uma URL válida. Use postgresql://usuario:senha@host:porta/banco.`,
    );
  }
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
    throw new Error(
      `${variable} precisa começar com postgresql://, como em postgresql://usuario:senha@host:porta/banco.`,
    );
  }
  if (databaseName(url) === '') {
    throw new Error(`${variable} não diz o banco (o nome depois da porta).`);
  }
  return url;
}

/** Nome do banco de uma URL de conexão. */
export function databaseName(url: URL | string): string {
  const parsed = typeof url === 'string' ? new URL(url) : url;
  return decodeComponent(parsed.pathname.replace(/^\//, ''));
}

/** As duas URLs apontam para o mesmo banco (host, porta e nome)? */
export function sameDatabase(a: URL | string, b: URL | string): boolean {
  const ua = typeof a === 'string' ? new URL(a) : a;
  const ub = typeof b === 'string' ? new URL(b) : b;
  return (
    ua.hostname.toLowerCase() === ub.hostname.toLowerCase() &&
    (ua.port || DEFAULT_PG_PORT) === (ub.port || DEFAULT_PG_PORT) &&
    databaseName(ua) === databaseName(ub)
  );
}

/**
 * Tira os códigos `%..` de um pedaço da URL (a senha com `@` vem como `%40`).
 * Um `%` solto não derruba com um erro genérico: a mensagem diz o que fazer.
 */
export function decodeComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    throw new Error(
      'Um % da URL do banco não forma um código válido. Na senha, troque % por %25.',
    );
  }
}

/** Fuso das sessões da API no banco, o mesmo do processo. */
export const DB_SESSION_TIME_ZONE = 'UTC';

/**
 * A URL com a sessão do banco em UTC (`-c timezone=UTC` no `options`),
 * somada ao que a URL já pede, como o `-c role=...` dos testes. O adaptador
 * do Prisma manda as datas em UTC, sem o fuso; com a sessão em outro fuso
 * (o Postgres instalado no Windows usa o do sistema), um `DEFAULT
 * CURRENT_TIMESTAMP` gravaria a hora local numa coluna sem fuso.
 */
export function withUtcSession(value: string): string {
  const url = new URL(value);
  const current = url.searchParams.get('options')?.trim();
  const utc = `-c timezone=${DB_SESSION_TIME_ZONE}`;
  url.searchParams.set('options', current ? `${current} ${utc}` : utc);
  return url.toString();
}
