/**
 * Banco dos testes de integração (`npm run test:int`).
 *
 * Os `*.int-spec.ts` rodam num banco separado, no mesmo servidor da
 * DIRECT_URL: o `daskclinic_test`. A URL vem de TEST_DATABASE_URL ou, sem
 * ela, da DIRECT_URL (ou da DATABASE_URL) com só o nome do banco trocado.
 * Duas travas impedem tocar no banco de desenvolvimento:
 * - o banco de destino tem de se chamar exatamente `daskclinic_test`;
 * - e não pode ser o mesmo (host, porta e nome) da DATABASE_URL ou da
 *   DIRECT_URL.
 */
import {
  databaseName,
  parseDatabaseUrl,
  sameDatabase,
} from '../../database/database-url';

export const TEST_DATABASE_NAME = 'daskclinic_test';

/**
 * Papel dos testes, sem login, sem superusuário e sem BYPASSRLS, com as
 * mesmas permissões do papel da API. O cliente "da API" nos testes entra como
 * o superusuário e troca para ele (`-c role=...`).
 */
export const TEST_APP_ROLE = 'daskclinic_test_app';

type Env = Record<string, string | undefined>;

/**
 * Confere que a URL aponta para o banco de teste: o nome exato e diferente
 * dos bancos do `.env` (`devEnv`). Recusa com a explicação.
 */
export function assertTestDatabaseUrl(url: string, devEnv: Env = {}): void {
  const parsed = parseDatabaseUrl(url, 'TEST_DATABASE_URL');
  const name = databaseName(parsed);
  if (name !== TEST_DATABASE_NAME) {
    throw new Error(
      `O banco de teste precisa se chamar exatamente "${TEST_DATABASE_NAME}" (veio "${name}"). Ajuste a TEST_DATABASE_URL.`,
    );
  }
  for (const key of ['DATABASE_URL', 'DIRECT_URL']) {
    const other = devEnv[key]?.trim();
    if (other && sameDatabase(other, parsed)) {
      throw new Error(
        `A TEST_DATABASE_URL aponta para o mesmo banco da ${key}. Os testes de integração apagam dados e nunca rodam no banco de desenvolvimento.`,
      );
    }
  }
}

/**
 * A URL do banco de teste a partir do ambiente: TEST_DATABASE_URL, ou a
 * DIRECT_URL (ou a DATABASE_URL) com o nome trocado por `daskclinic_test`.
 */
export function resolveTestDatabaseUrl(env: Env = process.env): string {
  const explicit = env.TEST_DATABASE_URL?.trim();
  let url: string;
  if (explicit) {
    url = explicit;
  } else {
    const base = env.DIRECT_URL?.trim() || env.DATABASE_URL?.trim();
    if (!base) {
      throw new Error(
        'Defina a DIRECT_URL no backend/.env (ou a TEST_DATABASE_URL) para os testes de integração.',
      );
    }
    const derived = parseDatabaseUrl(base, 'DIRECT_URL');
    derived.pathname = `/${TEST_DATABASE_NAME}`;
    url = derived.toString();
  }
  assertTestDatabaseUrl(url, env);
  return url;
}

/**
 * A URL já resolvida pelo `setup-env.ts`, conferida de novo antes de cada
 * uso.
 */
export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      'TEST_DATABASE_URL não definida. Rode os testes de integração com npm run test:int.',
    );
  }
  assertTestDatabaseUrl(url);
  return url;
}

/** A URL trocada para entrar como o papel dos testes (`-c role=...`). */
export function withTestAppRole(
  value: string,
  role: string = TEST_APP_ROLE,
): string {
  const url = new URL(value);
  url.searchParams.set('options', `-c role=${role}`);
  return url.toString();
}

/**
 * A URL do banco de teste que entra como o papel dos testes, como a API entra
 * com o papel dela.
 */
export function testAppRoleUrl(role: string = TEST_APP_ROLE): string {
  return withTestAppRole(testDatabaseUrl(), role);
}
