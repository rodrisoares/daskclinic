import {
  adultBornUntil,
  ageOf,
  ageOn,
  dateOf,
  dayOf,
  isMinorOn,
} from './patient-dates';

it('a idade muda no dia do aniversário', () => {
  expect(ageOn('2008-12-27', '2026-12-26')).toBe(17);
  expect(ageOn('2008-12-26', '2026-12-26')).toBe(18);
  expect(ageOn('2008-02-29', '2026-02-28')).toBe(17);
  expect(ageOn('2008-02-29', '2026-03-01')).toBe(18);
  expect(ageOf(null, '2026-12-26')).toBeNull();
});

it('sem a data, não é menor', () => {
  expect(isMinorOn(null, '2026-12-26')).toBe(false);
  expect(isMinorOn('2020-01-01', '2026-12-26')).toBe(true);
});

it('a data-limite dos 18 anos bate com a conta da idade', () => {
  expect(adultBornUntil('2026-12-26')).toBe('2008-12-26');
  // 2028 é bissexto, e 2010 não.
  expect(adultBornUntil('2028-02-29')).toBe('2010-02-28');
  for (const today of ['2026-02-28', '2026-03-01', '2028-02-29']) {
    const until = adultBornUntil(today);
    const next = new Date(`${until}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    expect(isMinorOn(until, today)).toBe(false);
    expect(isMinorOn(dayOf(next), today)).toBe(true);
  }
});

it('a data vai e volta do banco sem mudar de dia', () => {
  expect(dayOf(dateOf('1990-05-03'))).toBe('1990-05-03');
  expect([dayOf(null), dateOf(null)]).toEqual([null, null]);
});
