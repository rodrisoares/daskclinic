import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { ApiError } from '@/lib/api/api-error';
import { ownershipKey } from '@/lib/ownership/ownership-api';
import { activeClinicOf } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import { teamKey } from '@/lib/team/team-api';
import { subscriptionApi, subscriptionKey } from './subscription-api';
import type { SubscriptionView } from './subscription-api';

/** A equipe ou as vagas mudaram por outra pessoa: a tela está velha. */
const STALE_CODES = new Set(['CONFLICT', 'NOT_FOUND', 'FORBIDDEN']);
/** O `setTimeout` não conta mais que 24 dias. */
const LONGEST_TIMER_MS = 2 ** 31 - 1;

/** A situação entra na chave: quando ela muda, os dados de antes não servem. */
function useKey() {
  const clinic = activeClinicOf(useSession().session);
  return {
    clinic,
    queryKey: [...subscriptionKey(clinic?.id), clinic?.situation ?? ''],
  };
}

/** A assinatura da clínica aberta. Só para donos. */
export function useSubscription(enabled = true) {
  const { reload } = useSession();
  const { clinic, queryKey } = useKey();
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => subscriptionApi.view(signal),
    enabled: enabled && clinic?.role === 'OWNER',
    // A situação mudou e a sessão veio depois: o que já chegou serve, sem piscar.
    placeholderData: (last: SubscriptionView | undefined, lastQuery) =>
      last?.situation === clinic?.situation &&
      lastQuery?.queryKey[1] === queryKey[1]
        ? last
        : undefined,
    // Um convite aceito ou um pagamento aparece ao abrir a tela.
    staleTime: 0,
  });
  const { data, error } = query;
  const changed =
    error instanceof ApiError
      ? error.code === 'FORBIDDEN'
      : data !== undefined && data.situation !== clinic?.situation;
  const deadline =
    data?.situation === 'TRIAL'
      ? data.trialEndsAt
      : data?.situation === 'PAST_DUE'
        ? data.graceEndsAt
        : null;

  // A faixa e os cadeados saem da sessão.
  useEffect(() => {
    if (changed) void reload();
  }, [changed, reload]);

  // O prazo acaba com a tela aberta: a trava vale na hora.
  useEffect(() => {
    if (!deadline) return;
    const wait = Date.parse(deadline) - Date.now() + 1000;
    if (wait <= 0 || wait > LONGEST_TIMER_MS) return;
    const timer = setTimeout(() => void reload(), wait);
    return () => clearTimeout(timer);
  }, [deadline, reload]);

  return query;
}

/** Faz uma ação e põe na tela o que ela devolve. O erro segue para quem chamou. */
export function useSubscriptionAction() {
  const client = useQueryClient();
  const { clinic, queryKey } = useKey();
  const clinicId = clinic?.id;
  const key = JSON.stringify(queryKey);
  return useCallback(
    async (action: () => Promise<SubscriptionView>) => {
      const queryKey = JSON.parse(key) as string[];
      try {
        const next = await action();
        // Uma busca que saiu antes traria a tela de antes.
        await client.cancelQueries({ queryKey });
        client.setQueryData(queryKey, next);
        void client.invalidateQueries({ queryKey: teamKey(clinicId) });
        void client.invalidateQueries({ queryKey: ownershipKey(clinicId) });
        return next;
      } catch (error) {
        if (error instanceof ApiError && STALE_CODES.has(error.code)) {
          void client.invalidateQueries({ queryKey });
        }
        throw error;
      }
    },
    [client, clinicId, key],
  );
}
