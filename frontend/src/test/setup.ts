// Preparação de todos os testes do front (Vitest com jsdom).
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { resetClientErrors } from '@/lib/errors/client-errors';
import { setSignedInMark } from '@/lib/session/signed-in-mark';
import { server } from './msw/server';
import { installMatchMedia } from './viewport';

// Os testes sem tela rodam no ambiente do Node, que não tem `window`.
const hasWindow = typeof window !== 'undefined';

// Um pedido sem resposta combinada falha o teste, mesmo que a tela trate o erro.
const unhandled: string[] = [];

beforeAll(() => {
  server.listen({
    onUnhandledFrame: ({ frame, defaults }) => {
      const { request } = frame.data as { request?: Request };
      unhandled.push(request ? `${request.method} ${request.url}` : 'socket');
      defaults.error();
    },
  });
});

afterAll(() => server.close());

afterEach(() => {
  server.resetHandlers();
  resetClientErrors();
  const missing = unhandled.splice(0);
  if (missing.length > 0) {
    throw new Error(`Pedido sem resposta no teste: ${missing.join(', ')}`);
  }
});

beforeEach(() => {
  if (!hasWindow) return;
  installMatchMedia();
  // O jsdom não desenha a página, então não tem para onde rolar.
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
});

afterEach(() => {
  if (!hasWindow) return;
  // Desmonta o que cada teste renderizou, para um não vazar no próximo.
  cleanup();
  window.localStorage.clear();
  setSignedInMark(false);
  document.documentElement.className = '';
});
