import { type PriceTableDates, priceTimeline } from './price-tables';

const NOW = new Date('2026-12-22T12:00:00Z');
const day = (value: string | null) => value && new Date(`${value}T03:00:00Z`);
const table = (
  number: number,
  validFrom: string,
  existing: string | null = null,
  canceled = false,
): PriceTableDates => ({
  number,
  validFrom: day(validFrom) as Date,
  existingClinicsFrom: day(existing) as Date | null,
  createdAt: new Date(NOW.getTime() + number),
  canceledAt: canceled ? NOW : null,
});
const FIRST = table(1, '2026-12-15');
const show = (tables: PriceTableDates[]) => {
  const { current, change, canPrepare, statusOf } = priceTimeline(tables, NOW);
  return {
    current: current?.number,
    change: change && [
      change.table.number,
      change.replaces.number,
      change.canCancel,
    ],
    canPrepare,
    status: tables.map(statusOf),
  };
};

it('só a primeira tabela: nada está mudando', () => {
  expect(show([FIRST])).toEqual({
    ...{ current: 1, change: null, canPrepare: true, status: ['IN_FORCE'] },
  });
  expect(show([]).current).toBeUndefined();
});

it('marcada: dá para cancelar, e não para preparar outra', () => {
  expect(show([FIRST, table(2, '2027-01-01', '2027-02-01')])).toEqual({
    ...{ current: 1, change: [2, 1, true], canPrepare: false },
    status: ['IN_FORCE', 'SCHEDULED'],
  });
});

it('já vale para as novas: as duas valem, e não dá mais para cancelar', () => {
  expect(show([FIRST, table(2, '2026-12-20', '2027-02-01')])).toEqual({
    ...{ current: 2, change: [2, 1, false], canPrepare: true },
    status: ['IN_FORCE', 'IN_FORCE'],
  });
});

it('a data das clínicas atuais também pode vir antes', () => {
  expect(show([FIRST, table(2, '2027-03-01', '2026-12-20')]).change).toEqual([
    2,
    1,
    false,
  ]);
});

it('depois das duas datas, a anterior acabou; a cancelada não conta', () => {
  expect(
    show([
      FIRST,
      table(2, '2026-12-16', '2027-03-01', true),
      table(3, '2026-12-18', '2026-12-20'),
    ]),
  ).toEqual({
    ...{ current: 3, change: null, canPrepare: true },
    status: ['ENDED', 'CANCELED', 'IN_FORCE'],
  });
});

it('no mesmo dia, vale a criada por último', () => {
  expect(show([FIRST, table(2, '2026-12-15', '2026-12-16')]).current).toBe(2);
});
