import type { ReactNode } from 'react';
import type { SortValue } from './sort';

interface ColumnBase<Row> {
  id: string;
  cell: (row: Row) => ReactNode;
  /** A largura no computador, como "20%" ou "120px". */
  width?: string;
}

/** Coluna com um dado. O `sortValue` é obrigatório: toda coluna de dado ordena. */
export interface DataColumn<Row> extends ColumnBase<Row> {
  kind?: 'data';
  header: string;
  /** Com dois dados na célula, é o primeiro. */
  sortValue: (row: Row) => SortValue;
  /** Número e dinheiro ficam à direita. */
  align?: 'left' | 'right';
  /** Vazia, a tabela mostra um traço. O cartão não mostra a linha. */
  dash?: boolean;
}

/** Coluna de botões ou de escolha. O título é sempre o mesmo, e ela não ordena. */
export interface ActionColumn<Row> extends ColumnBase<Row> {
  kind: 'actions' | 'detail' | 'choose';
}

export type Column<Row> = DataColumn<Row> | ActionColumn<Row>;

export const ACTION_HEADERS: Record<ActionColumn<unknown>['kind'], string> = {
  actions: 'Ações',
  detail: 'Detalhe',
  choose: 'Escolher',
};

export function isDataColumn<Row>(
  column: Column<Row>,
): column is DataColumn<Row> {
  return column.kind === undefined || column.kind === 'data';
}

export function columnHeader<Row>(column: Column<Row>): string {
  return isDataColumn(column) ? column.header : ACTION_HEADERS[column.kind];
}
