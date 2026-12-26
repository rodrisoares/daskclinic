import { useState } from 'react';
import type { ReactNode } from 'react';
import { ErrorState } from '@/components/ui/screen-state';
import { LoadingLabel } from '@/components/ui/skeleton';
import { useElementWidth } from '@/hooks/use-element-width';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { CardList } from './card-list';
import { isDataColumn } from './columns';
import type { Column } from './columns';
import { nextSort, sortRows } from './sort';
import type { Sort } from './sort';
import { TableView } from './table-view';

export interface DataTableProps<Row> {
  /** O nome da tabela, para o leitor de tela. */
  caption: string;
  /** A primeira coluna de dado é o título do cartão no celular. */
  columns: Column<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  /** A ordem em que a tabela abre, marcada na coluna. */
  defaultSort?: Sort;
  /**
   * Para a lista que vem em partes: quem ordena é a API, e as linhas já chegam
   * em ordem. Sem os dois, a própria tabela ordena.
   */
  sort?: Sort;
  onSortChange?: (sort: Sort) => void;
  /** Só para as tabelas de ordem fixa (DRE, comparação de planos). */
  fixedOrder?: boolean;
  /** A linha de total, por coluna. Fica sempre no fim. */
  totals?: Record<string, ReactNode>;
  loading?: boolean;
  error?: { onRetry?: () => void; retrying?: boolean; description?: string };
  /** O que aparece sem nenhuma linha, em geral um `EmptyState`. */
  empty: ReactNode;
  /** Muitas colunas: letra e espaços menores, e títulos em duas linhas. */
  dense?: boolean;
  /** Abaixo desta largura, em pixels, as linhas viram cartões. */
  minWidth?: number;
}

/**
 * A tabela de lista: ordena por qualquer coluna de dado e vira cartões no
 * celular e onde não cabe.
 */
export function DataTable<Row>({
  columns,
  rows,
  defaultSort,
  sort: givenSort,
  onSortChange,
  fixedOrder = false,
  loading = false,
  error,
  empty,
  minWidth = 640,
  ...view
}: DataTableProps<Row>) {
  const [ownSort, setOwnSort] = useState(defaultSort);
  const [wrapperRef, width] = useElementWidth();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);

  const sort = onSortChange ? givenSort : ownSort;
  const sortBy = (column: string) =>
    (onSortChange ?? setOwnSort)(nextSort(sort, column));

  const sorted = columns.find((column) => column.id === sort?.column);
  const ordered =
    sort && sorted && isDataColumn(sorted) && !onSortChange && !fixedOrder
      ? sortRows(rows, sorted.sortValue, sort.direction)
      : rows;

  // Ao buscar de novo, as linhas que já estão na tela continuam nela.
  const waiting = loading && rows.length === 0;
  const asCards = !isDesktop || (width !== null && width < minWidth);
  const View = asCards ? CardList : TableView;

  let content: ReactNode;
  if (error) content = <ErrorState {...error} />;
  else if (!waiting && rows.length === 0) content = empty;
  else {
    content = (
      <View
        {...view}
        columns={columns}
        rows={ordered}
        waiting={waiting}
        sort={fixedOrder ? undefined : sort}
        onSort={fixedOrder ? undefined : sortBy}
      />
    );
  }

  return (
    <div ref={wrapperRef} aria-busy={loading} className="min-w-0">
      {loading && <LoadingLabel />}
      {content}
    </div>
  );
}
