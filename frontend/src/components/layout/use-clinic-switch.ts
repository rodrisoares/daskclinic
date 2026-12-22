import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useNotify } from '@/hooks/use-notify';
import { useSession } from '@/lib/session/session';

interface SwitchState {
  switchTo?: string;
}

/**
 * Troca a clínica sem sair. Primeiro vai ao Início, com a clínica no estado da
 * navegação: assim, uma janela com algo preenchido pergunta antes de se perder.
 */
export function useClinicSwitch(home: string): (clinicId: string) => void {
  const { clinic } = useSession();
  const navigate = useNavigate();
  return (clinicId) => {
    if (clinicId === clinic?.id) return;
    void navigate(home, {
      state: { switchTo: clinicId } satisfies SwitchState,
    });
  };
}

/** Na moldura: faz a troca pedida aqui e acompanha a que veio de outra aba. */
export function useFollowClinic(home: string): void {
  const { selectClinic, settle, switchedElsewhere, endedWhileOpen } =
    useSession();
  const location = useLocation();
  const { key } = location;
  const navigate = useNavigate();
  const notify = useNotify();
  const switchTo = (location.state as SwitchState | null)?.switchTo;
  const handled = useRef('');

  useEffect(() => {
    if (!switchTo || handled.current === key) return;
    handled.current = key;
    // Sem isto, o F5 repetiria a troca.
    void navigate(home, { replace: true, state: null });
    selectClinic(switchTo).catch((error: unknown) => notify.apiError(error));
  }, [switchTo, key, home, navigate, notify, selectClinic]);

  useEffect(() => {
    if (switchedElsewhere) {
      const { clinicName } = switchedElsewhere;
      void navigate(home, { replace: true });
      if (clinicName) {
        const article = /^cl[ií]nica\b/i.test(clinicName) ? 'a ' : '';
        notify.info(`Você trocou para ${article}${clinicName} em outra aba.`);
      }
    }
    if (switchedElsewhere || endedWhileOpen) settle();
  }, [switchedElsewhere, endedWhileOpen, home, navigate, notify, settle]);
}
