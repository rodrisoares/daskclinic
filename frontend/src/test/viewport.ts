import { act } from '@testing-library/react';

// O jsdom não tem o matchMedia. Este entende só o `min-width`, o que o front usa.
let width = 1440;
const listeners = new Set<() => void>();

function matches(query: string): boolean {
  const min = /min-width:\s*(\d+)px/.exec(query);
  return min ? width >= Number(min[1]) : false;
}

export function installMatchMedia(): void {
  width = 1440;
  listeners.clear();
  window.matchMedia = (query: string) =>
    ({
      get matches() {
        return matches(query);
      },
      media: query,
      addEventListener: (_type: string, listener: () => void) =>
        listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) =>
        listeners.delete(listener),
    }) as unknown as MediaQueryList;
}

/** Muda a largura da janela, em pixels. O padrão de cada teste é 1440. */
export function setViewportWidth(next: number): void {
  act(() => {
    width = next;
    listeners.forEach((listener) => listener());
  });
}
