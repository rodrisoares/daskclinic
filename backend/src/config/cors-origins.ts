type Env = Record<string, string | undefined>;

/** O front em desenvolvimento, quando o `CORS_ORIGIN` está vazio. */
export const DEFAULT_CORS_ORIGIN = 'http://localhost:5173';

/**
 * As origens que podem chamar a API pelo navegador (`CORS_ORIGIN`, separadas
 * por vírgula). Cada uma é exata: protocolo, host e porta, sem caminho nem
 * barra no fim. O `*` é recusado, porque a sessão vai em cookie. Em produção
 * a lista é obrigatória; nos outros ambientes, vale o front local.
 */
export function corsOrigins(env: Env = process.env): string[] {
  const items = (env.CORS_ORIGIN ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (items.length === 0) {
    if (env.NODE_ENV?.trim() === 'production') {
      throw new Error(
        'CORS_ORIGIN não definida. Em produção, diga o endereço do front, como https://app.exemplo.com.br.',
      );
    }
    return [DEFAULT_CORS_ORIGIN];
  }
  for (const item of items) {
    if (!isExactOrigin(item)) {
      throw new Error(
        `CORS_ORIGIN inválida: "${item}". Use só o endereço do front, sem caminho nem barra no fim, como ${DEFAULT_CORS_ORIGIN}. Separe vários por vírgula.`,
      );
    }
  }
  return [...new Set(items)];
}

function isExactOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      !url.hostname.includes('*') &&
      url.origin === value
    );
  } catch {
    return false;
  }
}
