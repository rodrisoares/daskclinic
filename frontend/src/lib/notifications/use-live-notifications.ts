import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { apiUrl } from '@/lib/api/api-url';
import { BELL_KEY, NOTIFICATIONS_KEY } from './notifications-api';
import { useBell } from './use-bell';

/** Sem o tempo real, o sino pergunta à API de minuto em minuto. */
export const POLL_MS = 60_000;
export const FIRST_RETRY_MS = 2_000;
const LONGEST_RETRY_MS = 60_000;
/** O `setTimeout` não conta mais que 24 dias. */
const LONGEST_TIMER_MS = 2 ** 31 - 1;

function onVisibilityChange(notify: () => void) {
  document.addEventListener('visibilitychange', notify);
  return () => document.removeEventListener('visibilitychange', notify);
}
const isVisible = () => document.visibilityState === 'visible';

/**
 * Mantém os avisos em dia: escuta a API em tempo real, com a aba à vista (o
 * navegador só abre 6 conexões por servidor), e busca de novo quando algo muda
 * ou um adiado volta.
 */
export function useLiveNotifications(): void {
  const client = useQueryClient();
  const visible = useSyncExternalStore(onVisibilityChange, isVisible);
  const [live, setLive] = useState(false);
  const { data } = useBell(live ? false : POLL_MS);
  const nextReturnAt = data?.nextReturnAt;

  const refresh = useCallback(
    () => void client.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
    [client],
  );

  useEffect(() => {
    if (!visible || typeof EventSource === 'undefined') return;
    let source: EventSource;
    let retry: ReturnType<typeof setTimeout>;
    let delay = FIRST_RETRY_MS;

    const open = () => {
      const opened = new EventSource(apiUrl('/notifications/stream'), {
        withCredentials: true,
      });
      source = opened;
      opened.addEventListener('status', (event: MessageEvent<string>) => {
        const status = JSON.parse(event.data) as { live: boolean };
        setLive(status.live);
        if (!status.live) return;
        delay = FIRST_RETRY_MS;
        // O que chegou enquanto ninguém escutava.
        refresh();
      });
      opened.addEventListener('changed', refresh);
      opened.addEventListener('error', () => {
        setLive(false);
        // Numa queda, o navegador tenta de novo sozinho; numa recusa, desiste.
        if (opened.readyState !== EventSource.CLOSED) return;
        // Quase sempre é o acesso de 15 minutos: este pedido o renova.
        void client.refetchQueries({ queryKey: BELL_KEY });
        retry = setTimeout(open, delay);
        delay = Math.min(delay * 2, LONGEST_RETRY_MS);
      });
    };

    open();
    return () => {
      clearTimeout(retry);
      source.close();
      setLive(false);
    };
  }, [visible, client, refresh]);

  useEffect(() => {
    if (!nextReturnAt) return;
    const wait = Math.max(0, Date.parse(nextReturnAt) - Date.now()) + 500;
    const timer = setTimeout(refresh, Math.min(wait, LONGEST_TIMER_MS));
    return () => clearTimeout(timer);
  }, [nextReturnAt, refresh]);
}
