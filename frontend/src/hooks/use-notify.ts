import { Toast } from '@base-ui/react/toast';
import { useMemo } from 'react';
import { errorMessage, isSessionOver } from '@/lib/api/api-error';

/** O tempo do aviso de sucesso na tela. O de erro fica até o OK. */
export const SUCCESS_TIMEOUT = 6000;

/** Um botão no aviso curto, antes do OK. */
export interface NotifyAction {
  label: string;
  onClick: () => void;
}

/**
 * O aviso curto de baixo da tela: `notify.success('Dados salvos.')`. O mesmo
 * aviso repetido não empilha: só recomeça a contagem.
 */
export function useNotify() {
  const { add } = Toast.useToastManager();
  return useMemo(() => {
    const error = (message: string) => {
      add({
        id: `error:${message}`,
        type: 'error',
        description: message,
        timeout: 0,
        priority: 'high',
      });
    };
    return {
      /** Com uma ação, como "Desfazer", só a última fica na tela. */
      success: (message: string, action?: NotifyAction) => {
        add({
          id: action ? 'action' : `success:${message}`,
          type: 'success',
          description: message,
          timeout: SUCCESS_TIMEOUT,
          data: { action },
        });
      },
      info: (message: string) => {
        add({
          id: `info:${message}`,
          type: 'info',
          description: message,
          timeout: SUCCESS_TIMEOUT,
        });
      },
      error,
      /** O erro de um pedido. O do fim da sessão fica para a tela de login. */
      apiError: (reason: unknown) => {
        if (!isSessionOver(reason)) error(errorMessage(reason));
      },
    };
  }, [add]);
}
