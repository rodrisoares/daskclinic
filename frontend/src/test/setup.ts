// Preparação de todos os testes do front (Vitest com jsdom).
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { installMatchMedia } from './viewport';

// Os testes sem tela rodam no ambiente do Node, que não tem `window`.
const hasWindow = typeof window !== 'undefined';

beforeEach(() => {
  if (!hasWindow) return;
  installMatchMedia();
  // O jsdom não desenha a página, então não tem para onde rolar.
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  if (!hasWindow) return;
  // Desmonta o que cada teste renderizou, para um não vazar no próximo.
  cleanup();
  window.localStorage.clear();
  document.documentElement.className = '';
});
