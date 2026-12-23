import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { ApiError } from '@/lib/api/api-error';
import { useSession } from '@/lib/session/session';
import { teamApi, teamKey } from './team-api';
import type { TeamView } from './team-api';

/** A lista mudou por outra pessoa: a da tela está velha. */
const STALE_CODES = new Set([
  'CONFLICT',
  'NOT_FOUND',
  'INVITE_INVALID',
  'FORBIDDEN',
  'TWO_FACTOR_NOT_ENABLED',
]);

export type RunTeamAction = (
  action: () => Promise<TeamView>,
) => Promise<TeamView>;

/** A equipe da clínica aberta. */
export function useTeam() {
  const { clinic } = useSession();
  return useQuery({
    queryKey: teamKey(clinic?.id),
    queryFn: ({ signal }) => teamApi.view(signal),
    // Um convite aceito aparece ao abrir a tela, sem esperar 1 minuto.
    staleTime: 0,
  });
}

/**
 * Faz uma ação e põe na tela a equipe que ela devolve. Uma recusa que mostra
 * que a tela está velha também a atualiza, e o erro segue para quem chamou.
 */
export function useTeamAction(): RunTeamAction {
  const client = useQueryClient();
  const clinicId = useSession().clinic?.id;
  return useCallback(
    async (action) => {
      const queryKey = teamKey(clinicId);
      try {
        const next = await action();
        // Uma busca que saiu antes traria a lista de antes.
        await client.cancelQueries({ queryKey });
        client.setQueryData(queryKey, next);
        return next;
      } catch (error) {
        const code = error instanceof ApiError ? error.code : '';
        if (code === 'NO_FREE_SEAT') {
          const counts = (error as ApiError).details as {
            used: number;
            seats: number;
          };
          client.setQueryData<TeamView>(
            queryKey,
            (team) =>
              team && {
                ...team,
                seats: {
                  ...team.seats,
                  used: counts.used,
                  total: counts.seats,
                },
              },
          );
        }
        if (code === 'NO_FREE_SEAT' || STALE_CODES.has(code)) {
          void client.invalidateQueries({ queryKey });
        }
        throw error;
      }
    },
    [client, clinicId],
  );
}
