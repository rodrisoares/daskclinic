// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  apiOrigin,
  contentSecurityPolicy,
  securityHeaders,
} from './security-headers.ts';

const API = 'http://localhost:3002';

/** As diretivas da CSP, pelo nome. */
function directives(dev: boolean): Record<string, string[]> {
  return Object.fromEntries(
    contentSecurityPolicy({ api: API, dev })
      .split('; ')
      .map((part) => part.split(' '))
      .map(([name, ...values]) => [name, values]),
  );
}

describe('apiOrigin', () => {
  it('sem valor, é a API local', () => {
    expect(apiOrigin(undefined)).toBe(API);
    expect(apiOrigin('  ')).toBe(API);
  });

  it('aceita o endereço com ou sem a barra no fim', () => {
    expect(apiOrigin('https://api.exemplo.com.br/')).toBe(
      'https://api.exemplo.com.br',
    );
    expect(apiOrigin('http://localhost:3012')).toBe('http://localhost:3012');
  });

  it.each([
    'localhost:3002',
    'api.exemplo.com.br',
    'http://localhost:3002/api',
    'http://localhost:3002/?a=1',
    "http://localhost:3002; script-src 'unsafe-inline'",
  ])('recusa %s', (value) => {
    expect(() => apiOrigin(value)).toThrow('VITE_API_URL inválida');
  });
});

describe('contentSecurityPolicy', () => {
  it('no build, só carrega scripts e estilos do próprio front', () => {
    const csp = directives(false);

    expect(csp['script-src']).toEqual(["'self'"]);
    expect(csp['style-src']).toEqual(["'self'"]);
    expect(csp['object-src']).toEqual(["'none'"]);
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
  });

  it('o captcha só é liberado quando está ligado', () => {
    const csp = contentSecurityPolicy({ api: API, dev: false, captcha: true });

    expect(csp).toContain(
      "script-src 'self' https://challenges.cloudflare.com",
    );
    expect(csp).toContain('frame-src https://challenges.cloudflare.com');
    expect(contentSecurityPolicy({ api: API, dev: false })).not.toContain(
      'cloudflare',
    );
  });

  it('no dev, as únicas folgas são o nonce e o worker do Vite', () => {
    const {
      'script-src': script,
      'style-src': style,
      'worker-src': worker,
      ...rest
    } = directives(true);
    const build = directives(false);

    expect(script).toEqual(["'self'", "'nonce-vite-dev'"]);
    expect(style).toEqual(["'self'", "'nonce-vite-dev'"]);
    expect(worker).toEqual(["'self'", 'blob:']);
    expect(build).not.toHaveProperty('worker-src');
    expect({ ...build, ...rest }).toEqual(build);
  });

  it.each([true, false])('nunca libera embutidos nem eval (dev: %s)', (dev) => {
    expect(contentSecurityPolicy({ api: API, dev })).not.toMatch(/unsafe|\*/);
  });

  it('libera a API para chamadas e imagens, e manda os avisos para ela', () => {
    const csp = directives(false);

    expect(csp['connect-src']).toEqual(["'self'", API]);
    expect(csp['img-src']).toContain(API);
    expect(csp['report-uri']).toEqual([`${API}/api/csp-report`]);
  });
});

describe('securityHeaders', () => {
  it('leva a CSP e os outros cabeçalhos', () => {
    expect(securityHeaders({ api: API, dev: false })).toEqual({
      'Content-Security-Policy': contentSecurityPolicy({
        api: API,
        dev: false,
      }),
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    });
  });
});
