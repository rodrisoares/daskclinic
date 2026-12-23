import type { SeedContext } from '../seed-part';
import { clinicId } from './accounts';
import { FIRST_PRICE_TABLE_ID, subscriptions } from './subscriptions';

type Upsert = { create: Record<string, unknown>; update: object };

it('a Modelo ativa, a Jardins a 3 dias do fim do teste e a Aurora no começo', async () => {
  const saved: Upsert[] = [];
  const prices: Upsert[] = [];
  const tx = {
    priceTable: { upsert: (args: Upsert) => prices.push(args) },
    subscription: { upsert: (args: Upsert) => saved.push(args) },
  };
  const now = new Date('2026-12-22T12:00:00Z');
  await subscriptions.run({ tx, now } as unknown as SeedContext);

  expect(prices).toMatchObject([
    {
      create: { id: FIRST_PRICE_TABLE_ID, baseMonthlyCents: 7990 },
      update: {},
    },
  ]);
  expect(prices[0].update).toEqual({});
  expect(
    saved.map(({ create }) => [
      create.clinicId,
      create.status,
      create.seats,
      (create.trialEndsAt as Date).toISOString(),
    ]),
  ).toEqual([
    [clinicId('modelo'), 'ACTIVE', 4, '2026-03-10T02:59:59.999Z'],
    [clinicId('jardins'), 'TRIAL', 2, '2026-12-26T02:59:59.999Z'],
    [clinicId('aurora'), 'TRIAL', 1, '2026-12-30T02:59:59.999Z'],
  ]);
});
