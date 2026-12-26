import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { ApiError } from '@/lib/api/api-error';
import { useSession } from '@/lib/session/session';
import { patientsApi } from './patients-api';
import type { PatientsQuery, PatientView } from './patients-api';

const rootKey = (clinicId = '') => ['patients', clinicId];

/** As recusas que mostram que a tela está velha. */
const STALE_CODES = new Set(['CONFLICT', 'NOT_FOUND', 'FORBIDDEN']);

/** Uma página da lista. Ao trocar um filtro, a anterior fica até a nova chegar. */
export function usePatients(query: PatientsQuery) {
  const { clinic } = useSession();
  return useQuery({
    queryKey: [...rootKey(clinic?.id), 'list', query],
    queryFn: ({ signal }) => patientsApi.list(query, signal),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
}

/** O cadastro inteiro, buscado de novo a cada tela ou janela que o abre. */
export function usePatient(id: string) {
  const { clinic } = useSession();
  return useQuery({
    queryKey: [...rootKey(clinic?.id), 'one', id],
    queryFn: ({ signal }) => patientsApi.one(id, signal),
    staleTime: 0,
    gcTime: 0,
  });
}

/** As etiquetas da clínica, para a janela de edição fora da lista. */
export function usePatientTags(enabled: boolean) {
  const { clinic } = useSession();
  return useQuery({
    queryKey: [...rootKey(clinic?.id), 'tags'],
    queryFn: ({ signal }) => patientsApi.tags(signal),
    enabled,
    staleTime: 0,
  });
}

/** Só os números de uma busca, se ela não tem letras. */
const isNumeric = (text: string) => /^[\d\s().+/-]+$/.test(text);

/** O mínimo para sugerir: 2 letras, ou 3 números de um CPF ou celular. */
export const canSuggest = (text: string): boolean =>
  isNumeric(text)
    ? text.replace(/\D/g, '').length >= 3
    : text.trim().length >= 2;

export function usePatientSuggestions(
  text: string,
  options: { adultsOnly?: true; exceptId?: string } = {},
) {
  const { clinic } = useSession();
  const params = { search: text.trim(), ...options };
  return useQuery({
    queryKey: [...rootKey(clinic?.id), 'suggestions', params],
    queryFn: ({ signal }) => patientsApi.suggestions(params, signal),
    enabled: clinic !== undefined && canSuggest(params.search),
    staleTime: 0,
  });
}

/** De quem já são o celular e o CPF. Só busca com um deles inteiro. */
export function usePatientCheck(fields: {
  phone: string | null;
  cpf: string | null;
  exceptId?: string;
}) {
  const { clinic } = useSession();
  const { phone, cpf, exceptId } = fields;
  return useQuery({
    queryKey: [...rootKey(clinic?.id), 'check', fields],
    queryFn: ({ signal }) =>
      patientsApi.check(
        {
          ...(phone && { phone }),
          ...(cpf && { cpf }),
          ...(exceptId && { exceptId }),
        },
        signal,
      ),
    enabled: phone !== null || cpf !== null,
    staleTime: 0,
    // Um aviso que não chegou não atrapalha: quem decide é a gravação.
    retry: false,
  });
}

/**
 * As gravações. Depois delas, as listas são buscadas de novo: um cadastro muda
 * de página, de filtro e de contagem. Uma recusa que mostra que a tela está
 * velha também as busca, e o erro segue para quem chamou.
 */
export function usePatientActions() {
  const client = useQueryClient();
  const clinicId = useSession().clinic?.id;

  const run = useCallback(
    async <Result>(action: () => Promise<Result>): Promise<Result> => {
      const refresh = () =>
        client.invalidateQueries({ queryKey: rootKey(clinicId) });
      try {
        const result = await action();
        void refresh();
        return result;
      } catch (error) {
        if (error instanceof ApiError && STALE_CODES.has(error.code)) {
          void refresh();
        }
        throw error;
      }
    },
    [client, clinicId],
  );

  /** Muda um cadastro. A página dele, se está aberta, já mostra a resposta. */
  const change = useCallback(
    async (action: () => Promise<PatientView>): Promise<PatientView> => {
      const patient = await run(action);
      client.setQueriesData<PatientView>(
        { queryKey: [...rootKey(clinicId), 'one', patient.id], exact: true },
        patient,
      );
      return patient;
    },
    [run, client, clinicId],
  );

  return useMemo(
    () => ({
      run,
      change,
      reactivate: (id: string): Promise<PatientView> =>
        change(() => patientsApi.reactivate(id)),
    }),
    [run, change],
  );
}
