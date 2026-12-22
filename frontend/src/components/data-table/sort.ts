export type SortValue = string | number | Date | null | undefined;

export interface Sort {
  column: string;
  direction: 'asc' | 'desc';
}

const TEXT = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

function isBlank(value: SortValue): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  return Number.isNaN(Number(value));
}

/**
 * Ordena uma cópia das linhas: número, dinheiro e data pelo valor, texto em ordem
 * alfabética, sem ligar para acento nem maiúscula. O vazio fica no fim nas duas
 * direções, e o empate mantém a ordem em que as linhas vieram.
 */
export function sortRows<Row>(
  rows: readonly Row[],
  read: (row: Row) => SortValue,
  direction: Sort['direction'],
): Row[] {
  const sign = direction === 'asc' ? 1 : -1;
  return [...rows].sort((rowA, rowB) => {
    const a = read(rowA);
    const b = read(rowB);
    if (isBlank(a) || isBlank(b))
      return Number(isBlank(a)) - Number(isBlank(b));
    if (typeof a === 'string' || typeof b === 'string') {
      return sign * TEXT.compare(String(a), String(b));
    }
    return sign * (Number(a) - Number(b));
  });
}

/** O primeiro toque ordena em ordem crescente, e o seguinte inverte. */
export function nextSort(sort: Sort | undefined, column: string): Sort {
  const ascending = sort?.column === column && sort.direction === 'asc';
  return { column, direction: ascending ? 'desc' : 'asc' };
}
