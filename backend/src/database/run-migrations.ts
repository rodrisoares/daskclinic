import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const BACKEND_ROOT = resolve(__dirname, '..', '..');

/**
 * Aplica as migrations no banco da URL (`prisma migrate deploy`), com a saída
 * do Prisma na tela. A URL passada vale mais que a do `.env`.
 */
export function runMigrations(url: string): void {
  const cli = require.resolve('prisma/build/index.js', {
    paths: [BACKEND_ROOT],
  });
  const result = spawnSync(process.execPath, [cli, 'migrate', 'deploy'], {
    cwd: BACKEND_ROOT,
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: url,
      DIRECT_URL: url,
      // O aviso manda instalar o Prisma 8, que o projeto não usa.
      PRISMA_HIDE_UPDATE_MESSAGE: '1',
    },
  });
  if (result.status !== 0) {
    throw new Error(
      `prisma migrate deploy falhou (código ${String(result.status)}).`,
    );
  }
}
