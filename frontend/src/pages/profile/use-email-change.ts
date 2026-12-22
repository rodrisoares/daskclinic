import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNotify } from '@/hooks/use-notify';
import { accountApi, EMAIL_CHANGE_KEY } from '@/lib/account/account-api';
import type { PendingEmailChange } from '@/lib/account/account-api';
import { ApiError } from '@/lib/api/api-error';

/** A troca já foi confirmada, cancelada ou desfeita em outro lugar. */
export const isChangeGone = (error: unknown): boolean =>
  error instanceof ApiError && error.code === 'EMAIL_CHANGE_MISSING';

/** A troca de e-mail que espera o código, e o que dá para fazer com ela. */
export function useEmailChange() {
  const client = useQueryClient();
  const notify = useNotify();
  const [canceling, setCanceling] = useState(false);
  const query = useQuery({
    queryKey: EMAIL_CHANGE_KEY,
    queryFn: ({ signal }) => accountApi.emailChange(signal),
  });
  const pending = query.data?.pending ?? null;

  const store = (next: PendingEmailChange) => {
    // Uma leitura mais antiga, ainda no caminho, não pode desfazer esta.
    void client.cancelQueries({ queryKey: EMAIL_CHANGE_KEY });
    client.setQueryData<PendingEmailChange>(EMAIL_CHANGE_KEY, next);
  };

  return {
    pending,
    /** Enquanto não se sabe, a tela não oferece uma troca nova. */
    loading: query.isPending,
    /** Quando o reenvio libera, em milissegundos. Com 0, já dá para pedir. */
    resendAt: pending?.resendInSeconds
      ? query.dataUpdatedAt + pending.resendInSeconds * 1000
      : 0,
    store,
    refresh: () => client.invalidateQueries({ queryKey: EMAIL_CHANGE_KEY }),
    canceling,
    /** Devolve se a troca deixou mesmo de existir. */
    cancel: async (): Promise<boolean> => {
      if (!pending || canceling) return false;
      setCanceling(true);
      try {
        await accountApi.cancelEmailChange();
        store({ pending: null });
        notify.success(
          `Troca cancelada. O código enviado para ${pending.newEmail} deixou de valer.`,
        );
        return true;
      } catch (error) {
        notify.apiError(error);
        return false;
      } finally {
        setCanceling(false);
      }
    },
  };
}

export type EmailChangeControl = ReturnType<typeof useEmailChange>;
