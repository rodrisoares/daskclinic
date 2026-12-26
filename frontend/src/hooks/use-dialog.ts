import { useState } from 'react';

/** Uma janela que começa do zero a cada abertura, pela `key`. */
export function useDialog<Target = true>() {
  const [state, setState] = useState<{
    open: boolean;
    round: number;
    target: Target | null;
  }>({ open: false, round: 0, target: null });
  return {
    /** Fica com o último alvo ao fechar, para o texto não sumir no caminho. */
    target: state.target,
    show: (target: Target) =>
      setState(({ round }) => ({ open: true, round: round + 1, target })),
    /** Vai na janela, junto com `key={dialog.round}`. */
    round: state.round,
    props: {
      open: state.open,
      onClose: () => setState((before) => ({ ...before, open: false })),
    },
  };
}
