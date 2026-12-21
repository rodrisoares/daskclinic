/** Porta padrão da API quando o ambiente não define `PORT`. */
export const DEFAULT_PORT = 3002;

const MAX_PORT = 65535;

/**
 * Lê a porta da API a partir do valor de `PORT`. Sem valor, usa a padrão.
 * Um valor que não seja um número inteiro entre 1 e 65535 derruba a subida,
 * em vez de a API abrir numa porta inesperada.
 */
export function resolvePort(value: string | undefined): number {
  const trimmed = value?.trim() ?? '';
  if (trimmed === '') return DEFAULT_PORT;

  const port = /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
  if (!Number.isInteger(port) || port < 1 || port > MAX_PORT) {
    throw new Error(
      `PORT inválida: "${value}". Use um número inteiro entre 1 e ${MAX_PORT}.`,
    );
  }
  return port;
}
