// @vitest-environment node
import { expect, it } from 'vitest';
import { cyclePrices, seatsText } from './plan-prices';

const TABLE = {
  baseMonthlyCents: 7990,
  seatMonthlyCents: 2290,
  semiannualDiscountPct: 10,
  annualDiscountPct: 25,
};

it.each([
  [1, 7990, 43146, 7191, 71910, 5993],
  [4, 14860, 84366, 14061, 154350, 12863],
])(
  'com %i vagas, o desconto vale só no valor base',
  (seats, monthly, semiannual, semiannualMonth, annual, annualMonth) => {
    expect(
      cyclePrices(TABLE, seats).map(({ totalCents, monthlyCents }) => [
        totalCents,
        monthlyCents,
      ]),
    ).toEqual([
      [monthly, monthly],
      [semiannual, semiannualMonth],
      [annual, annualMonth],
    ]);
  },
);

it('a conta de cada ciclo separa o valor base das vagas a mais', () => {
  expect(
    cyclePrices(TABLE, 3).map(({ months, baseCents, extraSeatsCents }) => [
      months,
      baseCents,
      extraSeatsCents,
    ]),
  ).toEqual([
    [1, 7990, 4580],
    [6, 43146, 27480],
    [12, 71910, 54960],
  ]);
});

it('singular e plural', () => {
  expect([seatsText(1), seatsText(2)]).toEqual(['1 vaga', '2 vagas']);
});
