import { Toast } from '@base-ui/react/toast';
import { useMemo } from 'react';

/** O tempo do aviso de sucesso na tela. O de erro fica até o OK. */
export const SUCCESS_TIMEOUT = 6000;

/**
 * O aviso curto de baixo da tela: `notify.success('Dados salvos.')`. O mesmo
 * aviso repetido não empilha: só recomeça a contagem.
 */
export function useNotify() {
  const { add } = Toast.useToastManager();
  return useMemo(
    () => ({
      success: (message: string) => {
        add({
          id: `success:${message}`,
          type: 'success',
          description: message,
          timeout: SUCCESS_TIMEOUT,
        });
      },
      error: (message: string) => {
        add({
          id: `error:${message}`,
          type: 'error',
          description: message,
          timeout: 0,
          priority: 'high',
        });
      },
    }),
    [add],
  );
}
