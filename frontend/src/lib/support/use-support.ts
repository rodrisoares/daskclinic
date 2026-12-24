import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useSession } from '@/lib/session/session';
import type { SupportView } from '@/lib/session/session-api';
import { ONGOING_KEY, supportApi } from './support-api';

export interface SupportState {
  view: SupportView;
  /** Há quanto tempo o acesso começou. */
  usedSeconds: number;
  /** Os segundos que faltam, contados agora. */
  secondsLeft: number;
  unlockedSecondsLeft: number;
  isUnlocked: boolean;
  /** O tempo acabou: a tela para até renovar ou encerrar. */
  isTimeUp: boolean;
}

/** Se a sessão é de um acesso de suporte. Não muda com o relógio. */
export const useIsSupport = (): boolean =>
  useSession().session?.support != null;

/** O atendente não vê valores, nem dentro da clínica. */
export const useHidesPrices = (): boolean =>
  useSession().session?.support?.staffRole === 'ATTENDANT';

/** O acesso de suporte em andamento, com os prazos a cada segundo. */
export function useSupport(): SupportState | null {
  const { session, receivedAt } = useSession();
  const view = session?.support ?? null;
  const [now, setNow] = useState(() => Date.now());
  const isOn = view !== null;
  useEffect(() => {
    if (!isOn) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isOn]);
  if (!view) return null;

  // Uma sessão mais nova que o último segundo contado ainda não gastou nada.
  const spent = Math.max(0, Math.floor((now - receivedAt) / 1000));
  const left = (seconds: number) => Math.max(0, seconds - spent);
  const secondsLeft = left(view.secondsLeft);
  const unlockedSecondsLeft = left(view.unlockedSecondsLeft);
  const isTimeUp = session?.pending === 'SUPPORT_TIME_UP' || secondsLeft === 0;
  return {
    ...{ view, secondsLeft, unlockedSecondsLeft, isTimeUp },
    isUnlocked: unlockedSecondsLeft > 0 && !isTimeUp,
    usedSeconds: view.usedSeconds + spent,
  };
}

const RETRY_MS = 15_000;

/**
 * Lê a sessão de novo quando um prazo vence: as alterações, o tempo do acesso e
 * o da renovação. Se a leitura falhar, tenta outra vez dali a pouco.
 */
export function useSupportDeadlines(): void {
  const { session, receivedAt, reload } = useSession();
  const view = session?.support;
  const [attempt, setAttempt] = useState(0);
  const next =
    view &&
    Math.min(
      ...[
        view.unlockedSecondsLeft,
        view.secondsLeft,
        view.renewSecondsLeft,
      ].filter((seconds) => seconds > 0),
    );

  useEffect(() => {
    if (!view) return;
    const due =
      receivedAt +
      (Number.isFinite(next) ? (next ?? 0) : 0) * 1000 +
      500 -
      Date.now();
    const timer = setTimeout(
      () => void reload().finally(() => setAttempt((count) => count + 1)),
      due > 0 ? due : attempt === 0 ? 0 : RETRY_MS,
    );
    return () => clearTimeout(timer);
  }, [view, next, receivedAt, attempt, reload]);
}

const ONGOING_EVERY_MS = 30_000;

/** Os acessos em andamento, para a equipe da plataforma. */
export const useOngoingAccesses = (enabled = true) =>
  useQuery({
    queryKey: ONGOING_KEY,
    queryFn: ({ signal }) => supportApi.ongoing(signal),
    enabled,
    staleTime: 0,
    refetchInterval: ONGOING_EVERY_MS,
  });
