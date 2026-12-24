// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { dayIn, nextTable, platformPrices, priceTable } from '@/test/platform';
import {
  comparePrices,
  formOf,
  priceDates,
  priceEdits,
  priceExamples,
  priceProblem,
  toNewTable,
} from './price-texts';

const prices = platformPrices();
const base = formOf(priceTable());
const ready = {
  ...base,
  baseMonthlyCents: 8990,
  newClinicsFrom: dayIn(0),
  existingClinicsFrom: dayIn(30),
};
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('priceProblem', () => {
  it('diz o que falta, na ordem da tela', () => {
    const of = (changes: object) =>
      priceProblem({ ...ready, ...changes }, prices);
    expect(of({ baseMonthlyCents: null })).toBe(
      'Preencha o valor base e o valor por vaga.',
    );
    expect(of({ seatMonthlyCents: 0 })).toMatch(/^Preencha/);
    for (const text of ['', '100', '-1', '1,5']) {
      expect(of({ annualDiscountPct: text })).toBe(
        'Os descontos de ciclo precisam ficar entre 0 e 99%.',
      );
    }
    expect(of({ newClinicsFrom: '' })).toMatch(/^Escolha as duas datas/);
    expect(of({ newClinicsFrom: dayIn(-1) })).toMatch(/não pode ser antes/);
    expect(of({ existingClinicsFrom: dayIn(29) })).toMatch(
      /precisam de 30 dias de aviso/,
    );
    expect(of({})).toBe('');
  });

  it('monta o pedido', () => {
    expect(toNewTable(ready)).toEqual({
      ...{ baseMonthlyCents: 8990, seatMonthlyCents: 2290 },
      ...{ semiannualDiscountPct: 10, annualDiscountPct: 25 },
      newClinicsFrom: dayIn(0),
      existingClinicsFrom: dayIn(30),
    });
  });
});

describe('os textos dos preços', () => {
  it('conta só o que mudou', () => {
    expect(priceEdits(base, base)).toEqual([]);
    const edits = priceEdits(base, { ...base, baseMonthlyCents: 8990 });
    expect(edits).toHaveLength(1);
    expect(plain(`${edits[0].from} ${edits[0].to}`)).toBe('R$ 79,90 R$ 89,90');
  });

  it('dá os exemplos de 1, 3 e 5 vagas', () => {
    expect(plain(priceExamples(priceTable()))).toBe(
      '1 vaga R$ 79,90 · 3 vagas R$ 125,70 · 5 vagas R$ 171,50',
    );
  });

  it('compara duas tabelas', () => {
    const rows = comparePrices(
      priceTable(),
      nextTable({ annualDiscountPct: 24, semiannualDiscountPct: 10 }),
    );
    expect(rows.map(({ difference }) => plain(difference))).toEqual([
      '+R$ 10,00',
      '+R$ 2,00',
      'igual',
      '−1 ponto',
      '+R$ 14,00',
    ]);
  });

  it('diz as datas de cada situação', () => {
    expect(priceDates(priceTable())).toBe(
      'Novas desde 01/09/2026 · atuais a partir de 01/10/2026 · criada em 01/09/2026 por Bruno Teixeira',
    );
    expect(priceDates(nextTable())).toMatch(/^Novas a partir de/);
    expect(
      priceDates(
        nextTable({
          status: 'CANCELED',
          canceledAt: '2026-12-08T12:00:00.000Z',
          canceledByName: 'Bruno',
        }),
      ),
    ).toBe('Cancelada em 08/12/2026 por Bruno, antes de começar');
  });
});
