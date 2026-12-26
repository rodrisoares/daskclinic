import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { ApiError } from '@/lib/api/api-error';
import { useSession } from '@/lib/session/session';
import { myProfessionalApi, professionalsApi } from './professionals-api';
import type {
  MyProfessionalView,
  ProfessionalsView,
} from './professionals-api';

/**
 * As recusas que mostram que a tela está velha. A de validação também: a tela já
 * confere os campos, então quem recusa é um horário da clínica que mudou.
 */
const STALE_CODES = new Set([
  'CONFLICT',
  'NOT_FOUND',
  'FORBIDDEN',
  'VALIDATION_ERROR',
]);

const listKey = (clinicId = '') => ['professionals', clinicId, 'list'];
const mineKey = (clinicId = '', userId = '') => [
  'professionals',
  clinicId,
  'mine',
  userId,
];

/** Quem tem agenda na clínica aberta. */
export function useProfessionals() {
  const { clinic } = useSession();
  return useQuery({
    queryKey: listKey(clinic?.id),
    queryFn: ({ signal }) => professionalsApi.list(signal),
    staleTime: 0,
  });
}

/** O perfil profissional de quem está no sistema. */
export function useMyProfessional(enabled = true) {
  const { clinic, session } = useSession();
  return useQuery({
    queryKey: mineKey(clinic?.id, session?.user.id),
    queryFn: ({ signal }) => myProfessionalApi.view(signal),
    staleTime: 0,
    enabled,
  });
}

/** Faz uma gravação e põe na tela o que ela devolve. */
function useSaveInto<View>(queryKey: string[]) {
  const client = useQueryClient();
  const hash = JSON.stringify(queryKey);
  return useCallback(
    async (action: () => Promise<View>): Promise<View> => {
      const key = JSON.parse(hash) as string[];
      try {
        const view = await action();
        // Uma busca que saiu antes traria os dados de antes.
        await client.cancelQueries({ queryKey: key });
        client.setQueryData(key, view);
        return view;
      } catch (error) {
        if (error instanceof ApiError && STALE_CODES.has(error.code)) {
          void client.invalidateQueries({ queryKey: key });
        }
        throw error;
      }
    },
    [client, hash],
  );
}

export const useSaveProfessionals = () =>
  useSaveInto<ProfessionalsView>(listKey(useSession().clinic?.id));

export function useSaveMyProfessional() {
  const { clinic, session } = useSession();
  return useSaveInto<MyProfessionalView>(mineKey(clinic?.id, session?.user.id));
}
