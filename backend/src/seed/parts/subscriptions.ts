import type { Prisma } from '@prisma/client';
import { DEFAULT_TIME_ZONE } from '../../common/utils/zoned-time';
import { trialEnd } from '../../modules/auth/signup/trial';
import { seedId } from '../seed-id';
import type { SeedPart } from '../seed-part';
import { type ClinicKey, clinicId } from './accounts';

const DAY_MS = 24 * 60 * 60_000;

/** A mesma linha que a migration cria. */
export const FIRST_PRICE_TABLE_ID = seedId('price-table:2026-12-15');
const FIRST_PRICES = {
  baseMonthlyCents: 7990,
  seatMonthlyCents: 2290,
  semiannualDiscountPct: 10,
  annualDiscountPct: 25,
  validFrom: new Date('2026-12-15T03:00:00Z'),
};

/** A Jardins está no 4º dia do teste: faltam 3. */
const SUBSCRIPTIONS: readonly {
  clinic: ClinicKey;
  status: 'TRIAL' | 'ACTIVE';
  seats: number;
  startedDaysAgo: number;
}[] = [
  { clinic: 'modelo', status: 'ACTIVE', seats: 4, startedDaysAgo: 295 },
  { clinic: 'jardins', status: 'TRIAL', seats: 2, startedDaysAgo: 4 },
  { clinic: 'aurora', status: 'TRIAL', seats: 1, startedDaysAgo: 0 },
];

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
      } satisfies Omit<Prisma.SubscriptionUncheckedCreateInput, 'clinicId'>;
      await tx.subscription.upsert({
        where: { clinicId: clinicId(clinic) },
        create: { clinicId: clinicId(clinic), ...data },
        update: data,
      });
    }
    return SUBSCRIPTIONS.length;
  },
};
