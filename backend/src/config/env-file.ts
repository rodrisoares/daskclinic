import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';

type Env = Record<string, string | undefined>;

/**
 * Carrega o `.env` da pasta de onde a API roda (`backend/`, nos comandos do
 * npm) para o ambiente.
 *
 * - O que já está no ambiente vale mais que o arquivo: `PORT=3012` na linha de
 *   comando ganha do `PORT` do `.env`, e as URLs do banco de teste ganham das
 *   do banco de desenvolvimento.
 * - Sem o arquivo, segue sem erro e devolve `false`: o ambiente pode vir
 *   inteiro de fora, como num servidor.
 * - Grava no `process.env` recebido, e não no ambiente do processo, como faria
 *   o `process.loadEnvFile`: assim vale também no Jest, que isola o
 *   `process.env` de cada arquivo de teste.
 */
export function loadEnvFile(
  path = resolve(process.cwd(), '.env'),
  env: Env = process.env,
): boolean {
  let content: string;
  try {
    content = readFileSync(path, 'utf8');
  } catch (err: unknown) {
    if (isMissingFile(err)) return false;
    throw err;
  }
  for (const [key, value] of Object.entries(parseEnv(content))) {
    if (env[key] === undefined) env[key] = value;
  }
  return true;
}

function isMissingFile(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    err.code === 'ENOENT'
  );
}
