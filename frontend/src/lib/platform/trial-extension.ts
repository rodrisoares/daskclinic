import {
  addDays,
  clockTime,
  dayOf,
} from '@/lib/notifications/notification-times';
import type { ClinicSummary } from './clinics-api';

/** Até quantos dias a partir de hoje uma data pode ser escolhida. */
const MAX_DAYS_AHEAD = 90;

export const EXTENSION_DAYS = [3, 7, 14] as const;

export interface TrialWindow {
  /** O dia em que cada opção pronta termina. */
  endAfter: (days: number) => string;
  /** O primeiro e o último dia que "Até uma data" aceita. */
  min: string;
  max: string;
  /** O último dia de agora, se o teste ainda corre. */
  currentEnd: string | null;
}

/** Conta do último dia do teste, ou de hoje se ele já acabou. */
export function trialWindow(
  { timezone, trialEndsAt }: Pick<ClinicSummary, 'timezone' | 'trialEndsAt'>,
  now: number,
): TrialWindow {
  const today = dayOf(clockTime(now, timezone));
  const end = trialEndsAt ? dayOf(clockTime(trialEndsAt, timezone)) : null;
  const currentEnd = end !== null && end >= today ? end : null;
  const base = currentEnd ?? today;
  return {
    endAfter: (days) => addDays(base, days),
    min: addDays(base, 1),
    max: addDays(today, MAX_DAYS_AHEAD),
    currentEnd,
  };
}
