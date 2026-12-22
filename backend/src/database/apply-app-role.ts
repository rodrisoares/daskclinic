import { Client } from 'pg';
import {
  APP_ROLE,
  appRoleFromDatabaseUrl,
  appRoleStatements,
} from './app-role';
import { connectionTarget, describeConnectionError } from './connection-error';
import { parseDatabaseUrl, sameDatabase } from './database-url';

/**
 * Cria ou atualiza o papel da API, com a senha da DATABASE_URL e as permissões
 * do banco. Entra como o superusuário, pela DIRECT_URL. Pode rodar de novo.
 * Devolve o que fez, sem mostrar a URL nem a senha.
 */
export async function applyAppRole(env: {
  DATABASE_URL?: string;
  DIRECT_URL?: string;
}): Promise<string> {
  const app = appRoleFromDatabaseUrl(env.DATABASE_URL);
  const directValue = env.DIRECT_URL?.trim();
  if (!directValue) {
    throw new Error(
      'DIRECT_URL não definida. Ponha no backend/.env a URL do superusuário (postgres), no mesmo banco da DATABASE_URL.',
    );
  }
  const direct = parseDatabaseUrl(directValue, 'DIRECT_URL');
  if (!sameDatabase(direct, app.url)) {
    throw new Error(
      'A DIRECT_URL e a DATABASE_URL apontam para bancos diferentes. As duas precisam do mesmo host, porta e banco.',
    );
  }

  const client = new Client({ connectionString: directValue });
  try {
    await client.connect();
  } catch (err: unknown) {
    throw new Error(
      `sem conexão pela DIRECT_URL: ${describeConnectionError(err, connectionTarget(direct))}`,
      { cause: err },
    );
  }

  try {
    const me = await client.query<{ name: string; rolsuper: boolean }>(
      'SELECT current_user AS name, rolsuper FROM pg_roles WHERE rolname = current_user',
    );
    if (!me.rows[0]?.rolsuper) {
      throw new Error(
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
    return `papel ${APP_ROLE} ${exists ? 'atualizado' : 'criado'} no banco ${app.database}, sem superusuário e sem BYPASSRLS.`;
  } finally {
    await client.end();
  }
}
