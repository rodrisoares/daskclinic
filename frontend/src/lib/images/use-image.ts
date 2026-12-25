import { useState } from 'react';
import { api } from '@/lib/api/client';

let waking: Promise<unknown> | null = null;

/**
 * Um pedido comum renova o acesso de 15 minutos quando ele venceu, o que a
 * imagem não faz sozinha. Várias imagens juntas esperam o mesmo pedido.
 */
function wakeSession(): Promise<unknown> {
  waking ??= api.get('/auth/session').finally(() => {
    waking = null;
  });
  return waking;
}

/**
 * Uma imagem da API: o endereço para o `<img>`, ou `null` quando não há ou não
 * deu para abrir. A que falha é tentada mais uma vez.
 */
export function useImage(source: string | null | undefined): {
  src: string | null;
  onError: () => void;
} {
  const [failed, setFailed] = useState({
    source: '',
    retried: false,
    over: false,
  });
  const isFailed = !!source && failed.source === source;
  const onError = () => {
    if (!source) return;
    if (isFailed && failed.retried) {
      setFailed({ source, retried: true, over: true });
      return;
    }
    setFailed({ source, retried: false, over: true });
    wakeSession().then(
      () => {
        setFailed({ source, retried: true, over: false });
      },
      () => undefined,
    );
  };
  if (!source || (isFailed && failed.over)) return { src: null, onError };
  return { src: isFailed ? `${source}#retry` : source, onError };
}
