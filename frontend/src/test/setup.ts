// Preparação de todos os testes do front (Vitest com jsdom).
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  // Desmonta o que cada teste renderizou, para um não vazar no próximo.
  cleanup();
});
