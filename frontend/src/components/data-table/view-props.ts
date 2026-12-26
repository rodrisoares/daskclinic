import type { ReactNode } from 'react';
import type { Column } from './columns';
import type { Sort } from './sort';

/** O que a tabela e os cartões recebem, já ordenado. */
export interface ViewProps<Row> {
  caption: string;
  columns: Column<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  totals?: Record<string, ReactNode>;
  /** Muitas colunas: letra e espaços menores, e títulos em duas linhas. */
  dense?: boolean;
  /** Mostra as linhas cinza no lugar dos dados. */
  waiting: boolean;
  sort: Sort | undefined;
  /** Sem ele, a ordem é fixa. */
  onSort: ((column: string) => void) | undefined;
}

export const SKELETON_ROWS = [0, 1, 2, 3, 4];
