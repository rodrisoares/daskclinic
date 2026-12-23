import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { pricesApi } from '@/lib/plan/prices-api';
import type { PriceTable } from '@/lib/plan/plan-prices';
import { useSession } from '@/lib/session/session';

/** De quanto em quanto tempo busca os preços de novo, depois de uma falha. */
const RETRY_MS = 10_000;

/** Os preços do site. Uma falha não vira aviso: a busca se repete sozinha. */
export function useSitePrices(): {
  prices: PriceTable | undefined;
  hasFailed: boolean;
} {
  const { status, reload } = useSession();
  const { data, errorUpdateCount } = useQuery({
    queryKey: ['prices'],
    queryFn: () => pricesApi.current(),
    // São iguais para todos, então ficam quando a pessoa é identificada.
    meta: { isPublic: true },
    refetchInterval: ({ state }) =>
      !state.data && state.errorUpdateCount > 0 && RETRY_MS,
  });

  // Os preços provam que a API voltou. Quem estava conectado é lido de novo,
  // para o "Ir para o sistema" não levar à falha da abertura.
  const hasPrices = data !== undefined;
  const isSessionLost = status === 'error';
  useEffect(() => {
    if (hasPrices && isSessionLost) void reload();
  }, [hasPrices, isSessionLost, reload]);

  return { prices: data, hasFailed: !data && errorUpdateCount > 0 };
}
