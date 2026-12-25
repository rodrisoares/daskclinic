import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

type Env = Record<string, string | undefined>;

/**
 * A pasta dos arquivos enviados: `UPLOADS_DIR`, ou `uploads/` onde a API roda.
 * Um caminho relativo conta a partir dali.
 */
export const uploadsRoot = (env: Env = process.env): string =>
  resolve(env.UPLOADS_DIR?.trim() || 'uploads');

/** O problema da pasta, para a conferência da subida. */
export function uploadsRootProblem(env: Env = process.env): string | null {
  const root = uploadsRoot(env);
  return existsSync(root) && !statSync(root).isDirectory()
    ? 'UPLOADS_DIR inválida: já existe um arquivo com esse nome. Use uma pasta.'
    : null;
}
