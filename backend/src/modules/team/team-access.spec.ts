import type { AuthSession } from '../auth/auth-types';
import { activeMembership } from './team-access';
import { monthlyCents } from './seats';

it('sem clínica aberta, pede a escolha', () => {
  expect(() =>
    activeMembership({ active: null } as unknown as AuthSession),
  ).toThrow('Escolha a clínica');
});

it('o desconto do ciclo vale só no valor base', () => {
  const prices = {
    ...{ baseMonthlyCents: 7990, seatMonthlyCents: 2290 },
    semiannualDiscountPct: 10,
    annualDiscountPct: 25,
  };
  expect(monthlyCents(prices, 'MONTHLY', 1)).toBe(7990);
  expect(monthlyCents(prices, 'MONTHLY', 4)).toBe(14860);
  expect(monthlyCents(prices, 'SEMIANNUAL', 4)).toBe(14061);
  expect(monthlyCents(prices, 'ANNUAL', 4)).toBe(12863);
});
