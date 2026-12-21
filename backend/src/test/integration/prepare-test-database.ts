/**
 * Prepara o banco dos testes de integração. Roda antes do Jest no
 * `npm run test:int`, ou sozinho com `npm run test:int:db`. Pode rodar
 * quantas vezes quiser:
 *
 * 1. Resolve a URL do banco de teste e confere que ela é o `daskclinic_test`,
 *    diferente do banco do `.env` (`test-database.ts`).
 * 2. Cria o banco se faltar, entrando no banco `postgres` do mesmo servidor.
 * 3. Aplica todas as migrations nele (`prisma migrate deploy`, com as URLs do
 *    banco de teste, que valem mais que as do `.env`).
 * 4. Garante o papel dos testes, sem login, com as mesmas permissões do papel
 *    da API, só no banco de teste, e tira a entrada no banco dos outros
 *    papéis (PUBLIC).
 *
 * O banco de desenvolvimento nunca é tocado, e nenhuma URL é mostrada.
 */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { Client, escapeIdentifier } from 'pg';
import { loadEnvFile } from '../../config/env-file';
import { appRoleAccessStatements } from '../../database/app-role';
import {
  connectionTarget,
  describeConnectionError,
} from '../../database/connection-error';
import { databaseName } from '../../database/database-url';
import {
  TEST_APP_ROLE,
  TEST_DATABASE_NAME,
  resolveTestDatabaseUrl,
} from './test-database';

const BACKEND_ROOT = resolve(__dirname, '..', '..', '..');

function fail(message: string): never {
  console.error(`[test-db] ${message}`);
  process.exit(1);
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function ensureDatabase(url: string): Promise<void> {
  const admin = new URL(url);
  admin.pathname = '/postgres';
  const client = new Client({ connectionString: admin.toString() });
  try {
    await client.connect();
  } catch (err: unknown) {
    fail(
      `sem conexão com o Postgres: ${describeConnectionError(err, connectionTarget(admin))}`,
    );
  }
  try {
    const { rowCount } = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [TEST_DATABASE_NAME],
    );
    if (rowCount === 0) {
      await client.query(
        `CREATE DATABASE ${escapeIdentifier(TEST_DATABASE_NAME)}`,
      );
      console.log(`[test-db] banco ${TEST_DATABASE_NAME} criado`);
    } else {
      console.log(`[test-db] banco ${TEST_DATABASE_NAME} já existe`);
    }
  } finally {
    await client.end();
  }
}

function migrate(url: string): void {
  const cli = require.resolve('prisma/build/index.js', {
    paths: [BACKEND_ROOT],
  });
  const result = spawnSync(process.execPath, [cli, 'migrate', 'deploy'], {
    cwd: BACKEND_ROOT,
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
  });
  if (result.status !== 0) {
    fail(`prisma migrate deploy falhou (código ${String(result.status)})`);
  }
}

async function ensureTestRole(url: string): Promise<void> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const { rows } = await client.query<{ db: string; me: string }>(
      'SELECT current_database() AS db, current_user AS me',
    );
    if (rows[0]?.db !== TEST_DATABASE_NAME) {
      fail(
        `conectado em "${rows[0]?.db}", e o esperado era ${TEST_DATABASE_NAME}`,
      );
    }
    const role = escapeIdentifier(TEST_APP_ROLE);
    const existing = await client.query(
      'SELECT 1 FROM pg_roles WHERE rolname = $1',
      [TEST_APP_ROLE],
    );
    if ((existing.rowCount ?? 0) === 0) {
      await client.query(
        `CREATE ROLE ${role} NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION`,
      );
    }
    // Como no banco da API: só o dono, os superusuários e o papel dos testes
    // entram. Os papéis de outros sistemas do mesmo Postgres ficam de fora.
    await client.query(
      `REVOKE CONNECT, TEMPORARY ON DATABASE ${escapeIdentifier(TEST_DATABASE_NAME)} FROM PUBLIC`,
    );
    for (const sql of appRoleAccessStatements({
      role: TEST_APP_ROLE,
      database: TEST_DATABASE_NAME,
      owner: rows[0].me,
    })) {
      await client.query(sql);
    }
  } finally {
    await client.end();
  }
}

async function main(): Promise<void> {
  loadEnvFile(resolve(BACKEND_ROOT, '.env'));
  let url: string;
  try {
    url = resolveTestDatabaseUrl(process.env);
  } catch (err: unknown) {
    fail(errorMessage(err));
  }
  const target = new URL(url);
  console.log(
    `[test-db] destino: ${target.hostname}:${target.port || '5432'}/${databaseName(target)}`,
  );
  await ensureDatabase(url);
  migrate(url);
  await ensureTestRole(url);
  console.log('[test-db] pronto');
}

main().catch((err: unknown) => {
  fail(errorMessage(err));
});
