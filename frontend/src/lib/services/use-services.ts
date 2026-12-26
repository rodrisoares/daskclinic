import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { ApiError } from '@/lib/api/api-error';
import { useSession } from '@/lib/session/session';
import { servicesApi } from './services-api';
import type { ServicesView, ServiceView } from './services-api';

const listKey = (clinicId = '') => ['services', clinicId, 'list'];
const oneKey = (clinicId = '', id: string) => ['services', clinicId, 'one', id];

/** As recusas que mostram que a tela está velha. */
const STALE_CODES = new Set([
  'CONFLICT',
  'NOT_FOUND',
  'FORBIDDEN',
  'NAME_TAKEN',
]);

/** As categorias e os serviços da clínica aberta. */
export function useServices() {
  const { clinic } = useSession();
  return useQuery({
    queryKey: listKey(clinic?.id),
    queryFn: ({ signal }) => servicesApi.list(signal),
    staleTime: 0,
  });
}

export function useService(id: string) {
  const { clinic } = useSession();
  return useQuery({
    queryKey: oneKey(clinic?.id, id),
    queryFn: ({ signal }) => servicesApi.one(id, signal),
    staleTime: 0,
  });
}

/** Põe na lista o serviço que a API devolveu, sem esperar a busca. */
function withService(list: ServicesView, service: ServiceView): ServicesView {
  const others = list.services.filter(({ id }) => id !== service.id);
  return {
    ...list,
    services: [...others, service].sort((a, b) =>
      a.name.localeCompare(b.name, 'pt-BR'),
    ),
  };
}

/**
 * As gravações. A resposta vai para as telas na hora. Uma recusa que mostra que
 * a tela está velha a busca de novo, e o erro segue para quem chamou.
 */
export function useServiceActions() {
  const client = useQueryClient();
  const clinicId = useSession().clinic?.id;

  const run = useCallback(
    async <View>(
      action: () => Promise<View>,
      show: (view: View) => void,
    ): Promise<View> => {
      const queryKey = ['services', clinicId ?? ''];
      try {
        const view = await action();
        // Uma busca que saiu antes traria os dados de antes.
        await client.cancelQueries({ queryKey });
        show(view);
        return view;
      } catch (error) {
        if (error instanceof ApiError && STALE_CODES.has(error.code)) {
          void client.invalidateQueries({ queryKey });
        }
        throw error;
      }
    },
    [client, clinicId],
  );

  return useMemo(
    () => ({
      saveService: (action: () => Promise<ServiceView>) =>
        run(action, (service) => {
          client.setQueryData(oneKey(clinicId, service.id), service);
          client.setQueryData<ServicesView>(
            listKey(clinicId),
            (list) => list && withService(list, service),
          );
        }),
      saveCategories: (action: () => Promise<ServicesView>) =>
        run(action, (list) => client.setQueryData(listKey(clinicId), list)),
    }),
    [client, clinicId, run],
  );
}
