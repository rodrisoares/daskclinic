import { useLayoutEffect, useRef } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';

/**
 * Tela nova começa no topo, mesmo com a anterior rolada. No Voltar, quem repõe o
 * ponto é o navegador, e trocar só o filtro ou a aba não mexe na rolagem.
 */
export function useScreenTop(): void {
  const { pathname } = useLocation();
  const type = useNavigationType();
  const last = useRef(pathname);

  useLayoutEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    if (type !== NavigationType.Pop)
      window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, type]);
}
