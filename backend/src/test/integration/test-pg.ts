import { Client } from 'pg';
import { testDatabaseUrl } from './test-database';

/**
 * Conexão direta do `pg` ao `daskclinic_test`, para os testes que precisam
 * controlar a transação e ver o código de erro do Postgres. Com `role`, entra
 * como o superusuário e troca para aquele papel (`-c role=...`).
 */
export async function connectTestClient(
  options: { role?: string } = {},
): Promise<Client> {
  const client = new Client({
    connectionString: testDatabaseUrl(),
    ...(options.role ? { options: `-c role=${options.role}` } : {}),
  });
  await client.connect();
  return client;
}

/** Roda `fn` numa transação que sempre volta atrás: nada fica no banco. */
export async function inRollback<T>(
  client: Client,
  fn: () => Promise<T>,
): Promise<T> {
  await client.query('BEGIN');
  try {
    return await fn();
  } finally {
    await client.query('ROLLBACK');
  }
}

/** O código do Postgres (SQLSTATE) de um erro, ou `undefined`. */
export function sqlState(err: unknown): string | undefined {
  return typeof err === 'object' && err !== null && 'code' in err
    ? String(err.code)
    : undefined;
}
