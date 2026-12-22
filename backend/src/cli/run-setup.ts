import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { loadEnvFile } from '../config/env-file';
import { APP_ROLE } from '../database/app-role';
import { applyAppRole } from '../database/apply-app-role';
import {
  connectionTarget,
  describeConnectionError,
} from '../database/connection-error';
import { missingSecrets } from '../config/secrets';
import { databaseName, parseDatabaseUrl } from '../database/database-url';
import { runMigrations } from '../database/run-migrations';

/** O banco do `docker-compose.yml`. */
export const COMPOSE_DATABASE = 'daskclinic';
export const COMPOSE_PASSWORD = 'postgres';
export const COMPOSE_DEFAULT_PORT = '5432';

const WAIT_MS = 60_000;
const RETRY_MS = 1_000;

type Env = Record<string, string | undefined>;
type DatabaseUrls = {
  DATABASE_URL: string;
  DIRECT_URL: string;
};

/** As URLs do banco do Docker, com a senha da API sorteada. */
export function composeUrls(
  port: string,
  password = randomBytes(24).toString('base64url'),
): DatabaseUrls {
  if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65_535) {
    throw new Error(
      `DB_PORT inválida: "${port}". Use só o número da porta, como 5434.`,
    );
  }
  const place = `localhost:${port}/${COMPOSE_DATABASE}`;
  return {
    DATABASE_URL: `postgresql://${APP_ROLE}:${password}@${place}`,
    DIRECT_URL: `postgresql://postgres:${COMPOSE_PASSWORD}@${place}`,
  };
}

/**
 * O `.env.example` com as URLs e as chaves do login preenchidas. O resto fica
 * igual.
 */
export function fillEnvExample(
  example: string,
  values: DatabaseUrls & { [name: string]: string },
): string {
  return Object.entries(values).reduce((text, [name, value]) => {
    const line = new RegExp(`^${name}=.*$`, 'm');
    if (!line.test(text)) {
      throw new Error(`O .env.example não tem a linha ${name}=.`);
    }
    return text.replace(line, () => `${name}="${value}"`);
  }, example);
}

/**
 * O Postgres ainda está subindo: vale tentar de novo. Nessa hora, a porta do
 * Docker já aceita a conexão e a corta em seguida, sem um código de erro.
 */
function isStarting(err: unknown): boolean {
  const { code, message } = (err ?? {}) as { code?: string; message?: string };
  return (
    ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', '57P03'].includes(code ?? '') ||
    /^(Connection terminated|timeout expired)/.test(message ?? '')
  );
}

/** Espera o banco aceitar conexões. Uma recusa, como a da senha, para na hora. */
export async function waitForDatabase(
  directUrl: string,
  { waitMs = WAIT_MS, retryMs = RETRY_MS, log = console.log } = {},
): Promise<void> {
  const deadline = Date.now() + waitMs;
  let warned = false;
  for (;;) {
    const client = new Client({
      connectionString: directUrl,
      connectionTimeoutMillis: 5_000,
    });
    try {
      await client.connect();
      await client.end();
      return;
    } catch (err: unknown) {
      if (!isStarting(err) || Date.now() >= deadline) {
        const reason = describeConnectionError(
          err,
          connectionTarget(new URL(directUrl)),
        );
        throw new Error(`${reason}\n${hint(err)}`, { cause: err });
      }
      if (!warned) log('esperando o banco responder...');
      warned = true;
      await new Promise((done) => setTimeout(done, retryMs));
    }
  }
}

function hint(err: unknown): string {
  return isStarting(err)
    ? 'Abra o Docker Desktop e rode "docker compose up -d --wait" na raiz do projeto.'
    : 'Se você usa o banco do Docker, pode haver outro PostgreSQL nesta porta. Veja "Problemas comuns" em docs/guia-de-instalacao.md.';
}

export interface SetupOptions {
  backendRoot: string;
  env?: Env;
  log?: (message: string) => void;
  wait?: { waitMs?: number; retryMs?: number };
}

/**
 * Deixa a máquina pronta para subir a API: as senhas no `.env`, o papel da API
 * e as migrations. Um `.env` que já existe é usado como está, e nunca muda.
 * Pode rodar de novo.
 */
export async function runSetup({
  backendRoot,
  env = process.env,
  log = console.log,
  wait,
}: SetupOptions): Promise<void> {
  const envPath = resolve(backendRoot, '.env');
  const values: Env = { ...env };
  let created: string | null = null;

  if (existsSync(envPath)) {
    loadEnvFile(envPath, values);
    log('o backend/.env já existe e fica como está.');
    const missing = Object.keys(missingSecrets(values));
    if (missing.length > 0) {
      log(
        `atenção: falta ${missing.join(' e ')} no backend/.env, e a API não sobe sem isso. Rode "npm run secrets".`,
      );
    }
  } else {
    // A porta sai do mesmo lugar em que o Docker Compose a lê.
    const compose: Env = { DB_PORT: env.DB_PORT };
    loadEnvFile(resolve(backendRoot, '..', '.env'), compose);
    const urls = composeUrls(compose.DB_PORT?.trim() || COMPOSE_DEFAULT_PORT);
    const example = readFileSync(resolve(backendRoot, '.env.example'), 'utf8');
    created = fillEnvExample(example, { ...urls, ...missingSecrets({}) });
    Object.assign(values, urls);
  }

  const directUrl = values.DIRECT_URL?.trim();
  if (!directUrl) {
    throw new Error('O backend/.env não tem a DIRECT_URL.');
  }
  const direct = parseDatabaseUrl(directUrl, 'DIRECT_URL');
  log(
    `banco: ${databaseName(direct)}, em ${direct.hostname}:${direct.port || '5432'}.`,
  );
  await waitForDatabase(directUrl, { ...wait, log });

  // Só depois de o banco aceitar: um .env com a porta errada atrapalharia a
  // próxima tentativa.
  if (created !== null) {
    writeFileSync(envPath, created, { flag: 'wx', mode: 0o600 });
    log(
      'backend/.env criado, com a senha do banco e as chaves do login sorteadas.',
    );
  }
  log(await applyAppRole(values));
  runMigrations(directUrl);
  log('pronto. Para subir a API: npm run start:dev');
}
