import { api } from '@/lib/api/client';
import type { BillingCycle } from '@/lib/plan/plan-prices';
import type { ClinicRole, ClinicSituation } from '@/lib/session/session-api';

/** Quem ocupa uma vaga: alguém da equipe ou um convite pendente. */
export interface SeatHolder {
  kind: 'member' | 'invite';
  id: string;
  name: string;
  role: ClinicRole;
  isMe: boolean;
  /** Só num convite. */
  expiresAt: string | null;
}

/** A assinatura da clínica aberta. Toda ação devolve a versão nova dela. */
export interface SubscriptionView {
  situation: ClinicSituation;
  holderName: string | null;
  /** O último instante do teste. */
  trialEndsAt: string | null;
  /** O dia do vencimento que não foi pago. */
  pastDueSince: string | null;
  /** O último instante do prazo extra. */
  graceEndsAt: string | null;
  readOnlySince: string | null;
  readOnlyBecause: 'TRIAL' | 'PAST_DUE' | null;
  canceledAt: string | null;
  /** Quando os dados de uma clínica cancelada são apagados. */
  purgeAt: string | null;
  isTrialNoticeDismissed: boolean;
  cycle: BillingCycle;
  /**
   * Por mês, no ciclo da clínica: com 1 vaga, e cada vaga a mais. Vazios para o
   * atendente, no acesso de suporte.
   */
  baseCents: number | null;
  seatCents: number | null;
  seats: number;
  seatHolders: SeatHolder[];
}

export interface SeatsChange {
  seats: number;
  /** As de agora, na tela: a API recusa se elas já mudaram. */
  currentSeats: number;
  /** Em somente leitura, quem perde a agenda e que convite é cancelado. */
  release: Pick<SeatHolder, 'kind' | 'id'>[];
}

export const subscriptionKey = (clinicId: string | null | undefined) => [
  'subscription',
  clinicId ?? '',
];

/** As rotas da assinatura. Só para donos. */
export const subscriptionApi = {
  view: (signal?: AbortSignal) =>
    api.get<SubscriptionView>('/subscription', { signal }),
  changeSeats: (change: SeatsChange) =>
    api.post<SubscriptionView>('/subscription/seats', change),
  setTrialNotice: (dismissed: boolean) =>
    api.post<SubscriptionView>('/subscription/trial-notice', { dismissed }),
};
