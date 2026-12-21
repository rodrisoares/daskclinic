import { useCallback, useSyncExternalStore } from 'react';

/** Se a media query vale agora. Acompanha a janela e o giro do aparelho. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
  );
}

/** A partir daqui, menu lateral e barra do topo. Abaixo, a versão de celular. */
export const DESKTOP_QUERY = '(min-width: 768px)';

/** A partir daqui, o menu lateral começa aberto. */
export const WIDE_QUERY = '(min-width: 1024px)';
