// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  formatCents,
  formatDate,
  formatDateTime,
  formatMoney,
  parseDate,
  parseMoney,
} from './format';

describe('dinheiro', () => {
  it.each([
    [0, '0,00'],
    [5, '0,05'],
    [123456, '1.234,56'],
    [2147483647, '21.474.836,47'],
  ])('%i centavos viram "%s"', (cents, text) => {
    expect(formatCents(cents)).toBe(text);
    expect(formatMoney(cents)).toBe(`R$\u00a0${text}`);
  });

  it('o negativo leva o sinal antes do R$', () => {
    expect(formatMoney(-9050)).toBe('-R$\u00a090,50');
  });

  it.each([
    ['1.234,56', 123456],
    ['1234,5', 123450],
    ['R$ 80', 8000],
    ['80.50', 8050],
    ['1.234', 123400],
    ['1.234.567', 123456700],
    ['0,07', 7],
    [',5', 50],
    ['12,', 1200],
    ['19,999', 1999],
  ])('lê "%s"', (text, cents) => {
    expect(parseMoney(text)).toBe(cents);
  });

  it.each(['', 'abc', 'R$ ', ','])('"%s" não é valor', (text) => {
    expect(parseMoney(text)).toBeNull();
  });

  it('vai e volta sem perder centavo', () => {
    for (let cents = 0; cents < 100_000; cents += 7) {
      expect(parseMoney(formatCents(cents))).toBe(cents);
    }
  });
});

describe('data', () => {
  it('vira dia, mês e ano, sem mudar de dia pelo fuso', () => {
    expect(formatDate('2026-12-21')).toBe('21/12/2026');
    expect(formatDate('2026-01-01T02:00:00.000Z')).toBe('01/01/2026');
  });

  it('lê a data digitada', () => {
    expect(parseDate('05/03/1990')).toBe('1990-03-05');
    expect(parseDate('29/02/2024')).toBe('2024-02-29');
  });

  it.each(['29/02/2026', '31/04/2026', '10/13/2026', '1/1/2026', '', '05/03'])(
    '"%s" não é data',
    (text) => {
      expect(parseDate(text)).toBeNull();
    },
  );
});

describe('formatDateTime', () => {
  it('mostra o dia e a hora no padrão brasileiro', () => {
    expect(formatDateTime(new Date(2026, 0, 5, 9, 7))).toBe(
      '05/01/2026 às 09:07',
    );
  });
});
