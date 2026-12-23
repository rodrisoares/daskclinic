import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { ApiError } from '@/lib/api/api-error';
import { useSession } from '@/lib/session/session';
import { teamKey } from '@/lib/team/team-api';
import { ownershipApi, ownershipKey } from './ownership-api';
import type { OwnershipView } from './ownership-api';

/** Os donos ou o pedido mudaram por outra pessoa: a tela está velha. */
const STALE_CODES = new Set(['CONFLICT', 'NOT_FOUND', 'FORBIDDEN']);

export function useOwnership() {
  const { clinic } = useSession();
  return useQuery({
    queryKey: ownershipKey(clinic?.id),
    queryFn: ({ signal }) => ownershipApi.view(signal),
    // A resposta do outro lado aparece ao abrir a tela.
    staleTime: 0,
  });
}

/** Faz uma ação e põe na tela o que ela devolve. O erro segue para quem chamou. */
export function useOwnershipAction() {
  const client = useQueryClient();
  const clinicId = useSession().clinic?.id;
  return useCallback(
    async (action: () => Promise<OwnershipView>) => {
      const queryKey = ownershipKey(clinicId);
      try {
        const next = await action();
        // Uma busca que saiu antes traria a tela de antes.
        await client.cancelQueries({ queryKey });
        client.setQueryData(queryKey, next);
        void client.invalidateQueries({ queryKey: teamKey(clinicId) });
      } catch (error) {
        if (error instanceof ApiError && STALE_CODES.has(error.code)) {
          void client.invalidateQueries({ queryKey });
        }
        throw error;
      }
    },
    [client, clinicId],
  );
}
