import { QueryClient } from '@tanstack/react-query';
import { ApiError, TIMEOUT } from './api-error';

/** Por quanto tempo uma tela usa o que já veio, sem buscar de novo. */
export const STALE_TIME_MS = 60_000;

/**
 * Tenta mais uma vez só o que pode dar certo na segunda: queda de conexão e
 * falha do servidor. Uma demora já custou a espera inteira.
 */
export function shouldRetry(failures: number, error: unknown): boolean {
  if (failures > 0 || !(error instanceof ApiError)) return false;
  if (error.code === TIMEOUT) return false;
  return error.isConnectivity || (error.status ?? 0) >= 500;
}

/**
 * Os dados valem por 1 minuto. Depois disso, abrir a tela, voltar à aba do
 * sistema ou recuperar a internet busca de novo.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: STALE_TIME_MS,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        retry: shouldRetry,
        // No padrão, sem internet, a busca fica parada em "carregando".
        networkMode: 'always',
      },
      // No padrão, um salvar sem internet ficaria guardado e sairia sozinho
      // depois, sem a pessoa saber.
      mutations: { networkMode: 'always' },
    },
  });
}
