import type { Prisma, SubscriptionStatus } from '@prisma/client';
import { DEFAULT_TIME_ZONE, endOfDay } from '../../common/utils/zoned-time';
import { trialEnd } from '../../modules/auth/signup/trial';
import { graceEnd } from '../../modules/subscription/situation';
import { seedId } from '../seed-id';
import type { SeedPart } from '../seed-part';
import { type ClinicKey, clinicId, userId } from './accounts';

const DAY_MS = 24 * 60 * 60_000;

/** A mesma linha que a migration cria. */
export const FIRST_PRICE_TABLE_ID = seedId('price-table:2026-12-15');
const FIRST_PRICES = {
  number: 1,
  baseMonthlyCents: 7990,
  seatMonthlyCents: 2290,
  semiannualDiscountPct: 10,
  annualDiscountPct: 25,
  validFrom: new Date('2026-12-15T03:00:00Z'),
};

/** A Jardins está no 4º dia do teste: faltam 3. */
const SUBSCRIPTIONS: readonly {
  clinic: ClinicKey;
  status: SubscriptionStatus;
  seats: number;
  startedDaysAgo: number;
}[] = [
  { clinic: 'modelo', status: 'ACTIVE', seats: 4, startedDaysAgo: 295 },
  { clinic: 'jardins', status: 'TRIAL', seats: 2, startedDaysAgo: 4 },
  { clinic: 'aurora', status: 'TRIAL', seats: 1, startedDaysAgo: 0 },
  { clinic: 'atrasada', status: 'PAST_DUE', seats: 2, startedDaysAgo: 160 },
  { clinic: 'leitura', status: 'READ_ONLY', seats: 3, startedDaysAgo: 220 },
  { clinic: 'cancelada', status: 'CANCELED', seats: 1, startedDaysAgo: 250 },
  { clinic: 'bloqueada', status: 'ACTIVE', seats: 1, startedDaysAgo: 140 },
];

/** Quantos dias depois do cancelamento os dados são eliminados. */
const PURGE_DAYS = 90;

/** As datas de cada situação, contadas a partir do seed. */
function situationDates(status: SubscriptionStatus, now: Date) {
  const day = (daysLater: number) =>
    endOfDay(now, DEFAULT_TIME_ZONE, daysLater);
  const none = {
    pastDueSince: null,
    readOnlySince: null,
    cancelEffectiveAt: null,
    purgeAt: null,
  };
  if (status === 'PAST_DUE') return { ...none, pastDueSince: day(-3) };
  if (status === 'READ_ONLY') {
    const pastDueSince = day(-10);
    const end = graceEnd(pastDueSince, DEFAULT_TIME_ZONE);
    return {
      ...none,
      pastDueSince,
      readOnlySince: new Date(end.getTime() + 1),
    };
  }
  if (status === 'CANCELED') {
    return {
      ...none,
      cancelEffectiveAt: day(-2),
      purgeAt: day(-2 + PURGE_DAYS),
    };
  }
  return none;
}

export const subscriptions: SeedPart = {
  name: 'assinaturas',
  async run({ tx, now }) {
    // Um preço já gravado não muda: só a falta dele é resolvida aqui.
    await tx.priceTable.upsert({
      where: { id: FIRST_PRICE_TABLE_ID },
      create: { id: FIRST_PRICE_TABLE_ID, ...FIRST_PRICES },
      update: {},
    });
    for (const { clinic, status, seats, startedDaysAgo } of SUBSCRIPTIONS) {
      const startedAt = new Date(now.getTime() - startedDaysAgo * DAY_MS);
      const data = {
        status,
        seats,
        cycle: 'MONTHLY',
        priceTableId: FIRST_PRICE_TABLE_ID,
        trialStartedAt: startedAt,
        trialEndsAt: trialEnd(startedAt, DEFAULT_TIME_ZONE),
        ...situationDates(status, now),
      } satisfies Omit<Prisma.SubscriptionUncheckedCreateInput, 'clinicId'>;
      await tx.subscription.upsert({
        where: { clinicId: clinicId(clinic) },
        create: { clinicId: clinicId(clinic), ...data },
        update: data,
      });
      // A clínica nasce junto com o teste: só a Aurora é de hoje.
      await tx.clinic.updateMany({
        where: { id: clinicId(clinic) },
        data: { createdAt: startedAt },
      });
    }
    // Os avisos do teste saem de novo depois de restaurar os exemplos.
    const ids = SUBSCRIPTIONS.map(({ clinic }) => clinicId(clinic));
    await tx.subscriptionNotice.deleteMany({
      where: { clinicId: { in: ids } },
    });
    await tx.priceChange.deleteMany({ where: { clinicId: { in: ids } } });
    await tx.clinic.updateMany({
      where: { id: { in: ids } },
      data: {
        blockedAt: null,
        blockedKind: null,
        blockedReason: null,
        blockedById: null,
      },
    });
    await tx.clinic.updateMany({
      where: { id: clinicId('bloqueada') },
      data: {
        blockedAt: new Date(now.getTime() - 3 * DAY_MS),
        blockedKind: 'ABUSE',
        blockedReason: 'Bloqueio de exemplo.',
        blockedById: userId('bruno'),
      },
    });
    return SUBSCRIPTIONS.length;
  },
};
