import type { SeedContext } from '../seed-part';
import { clinicId } from './accounts';
import { FIRST_PRICE_TABLE_ID, subscriptions } from './subscriptions';

type Upsert = { create: Record<string, unknown>; update: object };

it('a Modelo ativa, a Jardins a 3 dias do fim do teste e a Aurora no começo', async () => {
  const saved: Upsert[] = [];
  const prices: Upsert[] = [];
  const blocks: unknown[] = [];
  const tx = {
    priceTable: { upsert: (args: Upsert) => prices.push(args) },
    subscription: { upsert: (args: Upsert) => saved.push(args) },
    subscriptionNotice: { deleteMany: () => Promise.resolve({ count: 0 }) },
    priceChange: { deleteMany: () => Promise.resolve({ count: 0 }) },
    clinic: { updateMany: (args: unknown) => blocks.push(args) },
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
    saved
      .slice(0, 3)
      .map(({ create }) => [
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
  // Uma clínica por situação, com as datas contadas do dia do seed.
  expect(saved.slice(3).map(({ create }) => create)).toMatchObject([
    {
      status: 'PAST_DUE',
      pastDueSince: new Date('2026-12-20T02:59:59.999Z'),
    },
    {
      status: 'READ_ONLY',
      pastDueSince: new Date('2026-12-13T02:59:59.999Z'),
      readOnlySince: new Date('2026-12-20T03:00:00.000Z'),
    },
    {
      status: 'CANCELED',
      cancelEffectiveAt: new Date('2026-12-21T02:59:59.999Z'),
      purgeAt: new Date('2027-03-21T02:59:59.999Z'),
    },
    { clinicId: clinicId('bloqueada'), status: 'ACTIVE' },
  ]);
  expect(blocks.at(-1)).toMatchObject({
    where: { id: clinicId('bloqueada') },
    data: { blockedAt: new Date('2026-12-19T12:00:00Z') },
  });
});
