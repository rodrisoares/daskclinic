/** A API em desenvolvimento, quando o `VITE_API_URL` está vazio. */
export const DEFAULT_API_URL = 'http://localhost:3002';

/**
 * O nonce do servidor de desenvolvimento. É fixo, então não protege: serve só
 * para os scripts e estilos que o Vite embute passarem pela mesma CSP, sem o
 * `unsafe-inline`. Um embutido nosso, sem o nonce, é bloqueado como no build.
 */
export const DEV_NONCE = 'vite-dev';

/** A origem da API (protocolo, host e porta), a partir do `VITE_API_URL`. */
export function apiOrigin(value: string | undefined): string {
  const text = value?.trim() || DEFAULT_API_URL;
  const url = URL.canParse(text) ? new URL(text) : null;
  if (
    !url ||
    !['http:', 'https:'].includes(url.protocol) ||
    `${url.pathname}${url.search}${url.hash}` !== '/'
  ) {
    throw new Error(
      `VITE_API_URL inválida: "${text}". Use só o endereço da API, sem caminho, como ${DEFAULT_API_URL}.`,
    );
  }
  return url.origin;
}

interface PageOptions {
  /** A origem da API. */
  api: string;
  /** O servidor de desenvolvimento do Vite, e não o build. */
  dev: boolean;
}

/**
 * A CSP da página: o que o navegador pode carregar. Nada embutido na página e
 * nada de fora, além da API. Um serviço novo (captcha, mapa, fonte) entra na
 * diretiva dele. Os bloqueios são avisados à API.
 */
export function contentSecurityPolicy({ api, dev }: PageOptions): string {
  const nonce = dev ? [`'nonce-${DEV_NONCE}'`] : [];
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", ...nonce],
    'style-src': ["'self'", ...nonce],
    'img-src': ["'self'", 'data:', 'blob:', api],
    'font-src': ["'self'"],
    'connect-src': ["'self'", api],
    'object-src': ["'none'"],
    'frame-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
    'report-uri': [`${api}/api/csp-report`],
  };
  return Object.entries(directives)
    .map(([name, values]) => [name, ...values].join(' '))
    .join('; ');
}

/**
 * Os cabeçalhos de segurança da página, no `npm run dev` e no `npm run
 * preview`. O servidor da hospedagem precisa mandar os mesmos, os do build.
 */
export function securityHeaders(options: PageOptions): Record<string, string> {
  return {
    'Content-Security-Policy': contentSecurityPolicy(options),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    // A câmera fica liberada para o próprio sistema, por causa das fotos.
    'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  };
}
