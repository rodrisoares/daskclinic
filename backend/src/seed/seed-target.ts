import { parseDatabaseUrl } from '../database/database-url';

type Env = Record<string, string | undefined>;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/**
 * Confere que o seed pode gravar neste banco: só fora de produção e só na
 * própria máquina. São contas com senha conhecida, que não podem chegar a um
 * servidor de verdade. Devolve a URL lida.
 */
export function assertSeedTarget(value: string, env: Env = {}): URL {
  if (env.NODE_ENV?.trim() === 'production') {
    throw new Error('Os dados de exemplo não entram em produção (NODE_ENV).');
  }
  const url = parseDatabaseUrl(value, 'DIRECT_URL');
  // O `?host=` da URL vale mais que o host dela na conexão do `pg`.
  const hosts = [url.hostname, ...url.searchParams.getAll('host')];
  const remote = hosts.find((host) => !LOCAL_HOSTS.has(host.toLowerCase()));
  if (remote !== undefined) {
    throw new Error(
      `Os dados de exemplo só entram num banco desta máquina (localhost), e a URL aponta para "${remote}".`,
    );
  }
  return url;
}
