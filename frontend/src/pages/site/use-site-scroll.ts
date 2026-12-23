import { useLayoutEffect } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';

/** Onde a página estava em cada visita, para o Voltar. */
const positions = new Map<string, number>();

const jumpTo = (top: number) => window.scrollTo({ top, behavior: 'instant' });

/**
 * O lugar da página: a seção do endereço (`/#precos`) ao abrir, o mesmo ponto
 * ao voltar, e o alto da tela seguinte ao sair.
 */
export function useSiteScroll() {
  const { key, hash } = useLocation();
  const type = useNavigationType();

  // Só na abertura e na saída: dentro da página, o navegador cuida das seções.
  useLayoutEffect(() => {
    const saved = type === NavigationType.Pop ? positions.get(key) : undefined;
    if (saved !== undefined) jumpTo(saved);
    else if (hash) {
      document
        .getElementById(hash.slice(1))
        ?.scrollIntoView({ behavior: 'instant' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(
    () => () => {
      positions.set(key, window.scrollY);
    },
    [key],
  );
  useLayoutEffect(() => () => jumpTo(0), []);
}
