import { useEffect, useRef } from 'react';

/**
 * Num formulário em etapas, o botão clicado some ao trocar de etapa, e o foco
 * iria para o começo da página. Leva-o ao título da etapa nova.
 */
export function useStepFocus(step: number) {
  const ref = useRef<HTMLElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    // Quem já está num campo, como o que foi recusado, fica nele.
    if (document.activeElement !== document.body) return;
    const title = ref.current?.querySelector('h2');
    if (!title) return;
    title.tabIndex = -1;
    title.style.outline = 'none';
    title.focus();
  }, [step]);
  return ref;
}
