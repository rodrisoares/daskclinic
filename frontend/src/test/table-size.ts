import { vi } from 'vitest';

/** O jsdom mede tudo com 0, e a tabela viraria cartões. */
export function setTableWidth(width = 1200) {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, 0, width, 100),
  );
}
