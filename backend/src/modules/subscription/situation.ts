import type { SubscriptionStatus } from '@prisma/client';
import { endOfDay } from '../../common/utils/zoned-time';

/** Quantos dias uma clínica atrasada continua funcionando. */
export const GRACE_DAYS = 7;

/** A situação da clínica: a da assinatura, ou o bloqueio, que vale mais. */
export type Situation = SubscriptionStatus | 'BLOCKED';

/** O que decide a situação. A clínica de demonstração não tem assinatura. */
export interface SituationSource {
  timezone: string;
  blockedAt?: Date | null;
  subscription?: {
    status: SubscriptionStatus;
    trialEndsAt: Date | null;
    pastDueSince: Date | null;
  } | null;
}

/** O último instante da tolerância. */
export const graceEnd = (pastDueSince: Date, timeZone: string): Date =>
  endOfDay(pastDueSince, timeZone, GRACE_DAYS);

/**
 * Quando a clínica para de aceitar alterações se nada for pago, ou `null` nas
 * situações sem prazo.
 */
export function lockDate({
  timezone,
  subscription,
}: SituationSource): Date | null {
  if (subscription?.status === 'TRIAL') return subscription.trialEndsAt;
  if (subscription?.status === 'PAST_DUE' && subscription.pastDueSince) {
    return graceEnd(subscription.pastDueSince, timezone);
  }
  return null;
}

/**
 * A situação agora. O prazo vale na hora: não espera a tarefa agendada gravar
 * a mudança.
 */
export function situationOf(
  source: SituationSource,
  now = new Date(),
): Situation {
  if (source.blockedAt) return 'BLOCKED';
  const lock = lockDate(source);
  if (lock && lock < now) return 'READ_ONLY';
  return source.subscription?.status ?? 'ACTIVE';
}

/** Dá para ver, mas não para criar nem alterar. */
export const isReadOnly = (situation: Situation): boolean =>
  situation === 'READ_ONLY' || situation === 'CANCELED';

/** O que as consultas leem para saber a situação. */
export const SITUATION_SELECT = {
  timezone: true,
  blockedAt: true,
  subscription: {
    select: { status: true, trialEndsAt: true, pastDueSince: true },
  },
} as const;
