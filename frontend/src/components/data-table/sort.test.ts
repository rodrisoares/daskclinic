// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { nextSort, sortRows } from './sort';
import type { SortValue } from './sort';

const sort = (values: SortValue[], direction: 'asc' | 'desc' = 'asc') =>
  sortRows(values, (value) => value, direction);

describe('sortRows', () => {
  it('texto em ordem alfabética, sem ligar para acento nem maiúscula', () => {
    expect(sort(['Zélia', 'ana', 'Álvaro', 'Bia'])).toEqual([
      'Álvaro',
      'ana',
      'Bia',
      'Zélia',
    ]);
  });

  it('texto com número segue o número', () => {
    expect(sort(['Sala 10', 'Sala 2'])).toEqual(['Sala 2', 'Sala 10']);
  });

  it('número e data pelo valor', () => {
    expect(sort([1000, 90, 200])).toEqual([90, 200, 1000]);
    const [old, recent] = [new Date('2025-12-31'), new Date('2026-01-01')];
    expect(sort([recent, old])).toEqual([old, recent]);
  });

  it('o vazio fica no fim nas duas direções, e o zero não é vazio', () => {
    expect(sort([null, 2, 0, NaN])).toEqual([0, 2, null, NaN]);
    expect(sort(['', 'a', '  ', 'b'], 'desc')).toEqual(['b', 'a', '', '  ']);
    expect(sort([new Date(NaN), 5], 'desc')[0]).toBe(5);
  });

  it('o empate mantém a ordem, e a lista de fora não muda', () => {
    const rows = [
      { id: 1, value: 5 },
      { id: 2, value: 5 },
      { id: 3, value: 1 },
    ];
    const ids = (direction: 'asc' | 'desc') =>
      sortRows(rows, (row) => row.value, direction).map((row) => row.id);
    expect(ids('asc')).toEqual([3, 1, 2]);
    expect(ids('desc')).toEqual([1, 2, 3]);
    expect(rows.map((row) => row.id)).toEqual([1, 2, 3]);
  });
});

it('nextSort: crescente, depois inverte; outra coluna recomeça', () => {
  const first = nextSort(undefined, 'nome');
  expect(first).toEqual({ column: 'nome', direction: 'asc' });
  const second = nextSort(first, 'nome');
  expect(second.direction).toBe('desc');
  expect(nextSort(second, 'nome').direction).toBe('asc');
  expect(nextSort(second, 'saldo')).toEqual({
    column: 'saldo',
    direction: 'asc',
  });
});
