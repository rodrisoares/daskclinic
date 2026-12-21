import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP_VERSION_MAX } from './env.validation';

type Env = Record<string, string | undefined>;

let cached: string | null = null;

/**
 * A versão da API em execução, gravada em cada erro do registro (primeira e
 * última ocorrência), para saber em que versão um erro apareceu ou voltou.
 * Vem do `APP_VERSION` do ambiente; sem ele, da `version` do
 * `package.json`; senão, "dev".
 */
export function appVersion(): string {
  cached ??= resolveAppVersion(process.env);
  return cached;
}

/** Só para os testes: esquece a versão lida. */
export function resetAppVersionCache(): void {
  cached = null;
}

export function resolveAppVersion(
  env: Env,
  readPackageVersion: () => string | null = packageVersion,
): string {
  const version =
    env.APP_VERSION?.trim() ||
    env.npm_package_version?.trim() ||
    readPackageVersion() ||
    'dev';
  return version.slice(0, APP_VERSION_MAX);
}

function packageVersion(): string | null {
  try {
    const raw = readFileSync(join(process.cwd(), 'package.json'), 'utf8');
    const version = (JSON.parse(raw) as { version?: unknown }).version;
    return typeof version === 'string' && version.trim()
      ? version.trim()
      : null;
  } catch {
    return null;
  }
}
