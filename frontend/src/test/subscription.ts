import type { SessionClinic, SessionView } from '@/lib/session/session-api';
import type { SubscriptionView } from '@/lib/subscription/subscription-api';
import { SESSIONS } from './sessions';

const DAY = 24 * 60 * 60_000;

/** O último instante de um dia em São Paulo, contado de hoje. */
export function endOfDayIn(days: number): string {
  const today = new Date(Date.now() - 3 * 60 * 60_000)
    .toISOString()
    .slice(0, 10);
  return new Date(
    Date.parse(`${today}T02:59:59.999Z`) + (days + 1) * DAY,
  ).toISOString();
}

/** A assinatura da Clínica Modelo, com um convite pendente. */
export const subscriptionView = (
  changes: Partial<SubscriptionView> = {},
): SubscriptionView => ({
  situation: 'ACTIVE',
  holderName: 'Ana Lima',
  trialEndsAt: null,
  pastDueSince: null,
  graceEndsAt: null,
  readOnlySince: null,
  readOnlyBecause: null,
  canceledAt: null,
  purgeAt: null,
  isTrialNoticeDismissed: false,
  cycle: 'MONTHLY',
  baseCents: 7990,
  seatCents: 2290,
  seats: 4,
  seatHolders: [
    {
      ...{ kind: 'member', id: 'ana', name: 'Ana Lima', role: 'OWNER' },
      ...{ isMe: true, expiresAt: null },
    },
    {
      ...{ kind: 'member', id: 'carla', name: 'Carla Souza' },
      ...{ role: 'PROFESSIONAL', isMe: false, expiresAt: null },
    },
    {
      ...{ kind: 'invite', id: 'marina', name: 'Marina Castro' },
      ...{ role: 'PROFESSIONAL', isMe: false },
      expiresAt: '2027-01-15T15:00:00.000Z',
    },
  ],
  ...changes,
});

export const trialView = (days: number): SubscriptionView =>
  subscriptionView({ situation: 'TRIAL', trialEndsAt: endOfDayIn(days) });

/** Parada desde o fim do teste, em 11/12/2026. */
export const lockedView = (
  changes: Partial<SubscriptionView> = {},
): SubscriptionView =>
  subscriptionView({
    situation: 'READ_ONLY',
    trialEndsAt: '2026-12-12T02:59:59.999Z',
    readOnlySince: '2026-12-12T03:00:00.000Z',
    readOnlyBecause: 'TRIAL',
    ...changes,
  });

/** Alguém da equipe, com a clínica aberta na situação pedida. */
export const sessionIn = (
  situation: SessionClinic['situation'],
  who: 'ana' | 'fernanda' = 'ana',
  clinic: Partial<SessionClinic> = {},
): SessionView => {
  const session: SessionView = SESSIONS[who];
  const [first, ...others] = session.clinics;
  return {
    ...session,
    clinics: [{ ...first, ...clinic, situation }, ...others],
  };
};
