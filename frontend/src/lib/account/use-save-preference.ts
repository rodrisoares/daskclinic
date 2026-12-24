import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNotify } from '@/hooks/use-notify';
import { useSession } from '@/lib/session/session';
import { accountApi } from './account-api';
import type { AccountPreferences } from './account-api';

export const preferenceKey = (name: keyof AccountPreferences) => [
  'preference',
  name,
];

/**
 * Guarda na conta uma escolha que a tela já aplicou. A sessão só muda quando a
 * API confirma. Cliques seguidos vão um de cada vez, na ordem, e o `onSettled`
 * é do último: nele a tela volta a mostrar o que está na sessão. No acesso de
 * suporte, a escolha não vai para a conta de ninguém: vale só nesta página.
 */
export function useSavePreference<Name extends keyof AccountPreferences>(
  name: Name,
  onSettled: (result: { failed: boolean }) => void,
): (value: AccountPreferences[Name]) => void {
  const client = useQueryClient();
  const notify = useNotify();
  const { patchUser, session } = useSession();
  const isSupport = session?.support != null;
  const mutationKey = preferenceKey(name);

  const { mutate } = useMutation({
    mutationKey,
    scope: { id: mutationKey.join(':') },
    mutationFn: async (value: AccountPreferences[Name]) => {
      if (!isSupport) await accountApi.savePreferences({ [name]: value });
    },
    onSuccess: (_, value) => patchUser({ [name]: value }),
    onError: (error) => notify.apiError(error),
    onSettled: (_, error) => {
      if (client.isMutating({ mutationKey }) <= 1) {
        onSettled({ failed: error !== null });
      }
    },
  });
  return mutate;
}
