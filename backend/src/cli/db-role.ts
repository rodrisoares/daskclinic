/**
 * `npm run db:role`: cria ou atualiza o papel da API no PostgreSQL, com a
 * senha que está na DATABASE_URL, e dá a ele as permissões do banco.
 *
 * - Entra como o superusuário, pela DIRECT_URL, no mesmo banco da
 *   DATABASE_URL.
 * - Pode rodar quantas vezes quiser: depois de trocar a senha no `.env`,
 *   basta rodar de novo.
 * - Nada é mostrado da URL nem da senha.
 */
import { Client } from 'pg';
import {
  APP_ROLE,
  appRoleFromDatabaseUrl,
  appRoleStatements,
} from '../database/app-role';
import {
  connectionTarget,
  describeConnectionError,
} from '../database/connection-error';
import { parseDatabaseUrl, sameDatabase } from '../database/database-url';
import { loadEnvFile } from '../config/env-file';

function fail(message: string): never {
  console.error(`[db:role] ${message}`);
  process.exit(1);
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function main(): Promise<void> {
  loadEnvFile();
  const app = appRoleFromDatabaseUrl(process.env.DATABASE_URL);
  const directValue = process.env.DIRECT_URL?.trim();
  if (!directValue) {
    fail(
      'DIRECT_URL não definida. Ponha no backend/.env a URL do superusuário (postgres), no mesmo banco da DATABASE_URL.',
    );
  }
  const direct = parseDatabaseUrl(directValue, 'DIRECT_URL');
  if (!sameDatabase(direct, app.url)) {
    fail(
      'A DIRECT_URL e a DATABASE_URL apontam para bancos diferentes. As duas precisam do mesmo host, porta e banco.',
    );
  }

  const client = new Client({ connectionString: directValue });
  try {
    await client.connect();
  } catch (err: unknown) {
    fail(
      `sem conexão pela DIRECT_URL: ${describeConnectionError(err, connectionTarget(direct))}`,
    );
  }

  try {
    const me = await client.query<{ name: string; rolsuper: boolean }>(
      'SELECT current_user AS name, rolsuper FROM pg_roles WHERE rolname = current_user',
    );
    if (!me.rows[0]?.rolsuper) {
      fail(
        `a DIRECT_URL entra como "${me.rows[0]?.name ?? '?'}", que não é superusuário. Use o postgres.`,
      );
    }
    const existing = await client.query(
      'SELECT 1 FROM pg_roles WHERE rolname = $1',
      [APP_ROLE],
    );
    const exists = (existing.rowCount ?? 0) > 0;

    // Tudo numa transação: um erro no meio não deixa o papel pela metade.
    await client.query('BEGIN');
    try {
      for (const sql of appRoleStatements({
        role: APP_ROLE,
        password: app.password,
        database: app.database,
        owner: me.rows[0].name,
        exists,
      })) {
        await client.query(sql);
      }
      await client.query('COMMIT');
    } catch (err: unknown) {
      await client.query('ROLLBACK');
      throw err;
    }
    console.log(
      `[db:role] papel ${APP_ROLE} ${exists ? 'atualizado' : 'criado'} no banco ${app.database}, sem superusuário e sem BYPASSRLS.`,
    );
  } finally {
    await client.end();
  }
}

main().catch((err: unknown) => {
  fail(errorMessage(err));
});
