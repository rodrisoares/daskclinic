import { useId, useState } from 'react';
import { useLocation } from 'react-router';

/** O painel aberto agora, para o próximo a abrir poder fechá-lo. */
const openPanel: { id: string | null; close: () => void } = {
  id: null,
  close: () => undefined,
};

/**
 * Se um painel está aberto. Só um fica aberto por vez, e ele fecha sozinho quando
 * a tela muda, por um link de dentro dele, pela barra do celular ou pelo botão
 * Voltar.
 */
export function usePanelOpen(): [
  open: boolean,
  setOpen: (open: boolean) => void,
] {
  const id = useId();
  const { key } = useLocation();
  const [state, setState] = useState({ key, open: false });
  if (state.key !== key) setState({ key, open: false });

  const setOpen = (open: boolean) => {
    if (open) {
      if (openPanel.id !== id) openPanel.close();
      openPanel.id = id;
      openPanel.close = () => setState({ key, open: false });
    }
    setState({ key, open });
  };

  return [state.key === key && state.open, setOpen];
}
