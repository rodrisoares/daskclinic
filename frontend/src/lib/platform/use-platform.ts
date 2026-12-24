import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback } from 'react';
import { ApiError } from '@/lib/api/api-error';
import { CLINICS_KEY, clinicKey, clinicsApi } from './clinics-api';
import type { ClinicDetail, ClinicsQuery } from './clinics-api';
import {
  acceptancesKey,
  DOCUMENTS_KEY,
  documentsApi,
  documentTextKey,
} from './documents-api';
import type { DocumentKind } from './documents-api';
import { PLATFORM_PRICES_KEY, platformPricesApi } from './prices-api';

/** As recusas que mostram que outra pessoa mexeu antes. */
const STALE_CODES = new Set(['CONFLICT', 'NOT_FOUND', 'FORBIDDEN']);

const isStale = (error: unknown) =>
  error instanceof ApiError && STALE_CODES.has(error.code);

/** A lista. Ao mudar um filtro, a de antes fica na tela até a nova chegar. */
export const useClinics = (query: ClinicsQuery) =>
  useQuery({
    queryKey: [...CLINICS_KEY, query],
    queryFn: ({ signal }) => clinicsApi.list(query, signal),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });

export const useClinic = (id: string) =>
  useQuery({
    queryKey: clinicKey(id),
    queryFn: ({ signal }) => clinicsApi.detail(id, signal),
    staleTime: 0,
  });

export const usePlatformPrices = () =>
  useQuery({
    queryKey: PLATFORM_PRICES_KEY,
    queryFn: ({ signal }) => platformPricesApi.view(signal),
    staleTime: 0,
  });

export const useDocuments = () =>
  useQuery({
    queryKey: DOCUMENTS_KEY,
    queryFn: ({ signal }) => documentsApi.list(signal),
    staleTime: 0,
  });

export const useDocumentText = (id: string | null) =>
  useQuery({
    queryKey: documentTextKey(id ?? ''),
    queryFn: ({ signal }) => documentsApi.text(id ?? '', signal),
    enabled: id !== null,
    staleTime: 0,
  });

export const useAcceptances = (kind: DocumentKind, enabled: boolean) =>
  useQuery({
    queryKey: acceptancesKey(kind),
    queryFn: ({ signal }) => documentsApi.acceptances(kind, signal),
    enabled,
    staleTime: 0,
  });

/**
 * Faz uma ação numa clínica e põe na tela o que ela devolve. A lista é buscada
 * de novo. Uma recusa que mostra que a tela está velha também a atualiza.
 */
export function useClinicAction(id: string) {
  const client = useQueryClient();
  return useCallback(
    async <T extends ClinicDetail | { clinic: ClinicDetail }>(
      action: () => Promise<T>,
    ): Promise<T> => {
      const queryKey = clinicKey(id);
      try {
        const answer = await action();
        // Uma busca que saiu antes traria a clínica de antes.
        await client.cancelQueries({ queryKey });
        client.setQueryData<ClinicDetail>(
          queryKey,
          'clinic' in answer ? answer.clinic : answer,
        );
        void client.invalidateQueries({ queryKey: CLINICS_KEY });
        return answer;
      } catch (error) {
        if (isStale(error)) void client.invalidateQueries({ queryKey });
        throw error;
      }
    },
    [client, id],
  );
}

/** O mesmo para uma visão inteira: os preços ou os documentos. */
export function useViewAction<View>(queryKey: readonly unknown[]) {
  const client = useQueryClient();
  return async (action: () => Promise<View>): Promise<View> => {
    try {
      const next = await action();
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, next);
      // Os textos e os aceites guardados podem ter mudado junto.
      void client.invalidateQueries({
        queryKey,
        predicate: (query) => query.queryKey.length > queryKey.length,
      });
      return next;
    } catch (error) {
      if (isStale(error)) void client.invalidateQueries({ queryKey });
      throw error;
    }
  };
}
