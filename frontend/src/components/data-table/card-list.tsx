import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { isDataColumn } from './columns';
import type { DataColumn } from './columns';
import { SortSheet } from './sort-sheet';
import { SKELETON_ROWS } from './view-props';
import type { ViewProps } from './view-props';

const CARD =
  'flex flex-col gap-2.5 border-b border-overlay-divider px-4 py-3.5 last:border-b-0';

function Pairs<Row>({
  columns,
  read,
}: {
  columns: DataColumn<Row>[];
  read: (column: DataColumn<Row>) => ReactNode;
}) {
  return (
    <dl className="flex flex-col gap-1.5 text-sm">
      {columns.map((column) => {
        const value = read(column);
        if (value === null || value === undefined || value === '') return null;
        return (
          <div
            key={column.id}
            className="flex items-start justify-between gap-4"
          >
            <dt className="flex-none text-[13px] leading-5 text-muted-foreground">
              {column.header}
            </dt>
            <dd className="min-w-0 text-right wrap-anywhere">{value}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/** As linhas em cartões, para o celular e onde a tabela não cabe. */
export function CardList<Row>({
  caption,
  columns,
  rows,
  rowKey,
  totals,
  waiting,
  sort,
  onSort,
}: ViewProps<Row>) {
  const [title, ...others] = columns.filter(isDataColumn);
  const buttons = columns.filter((column) => !isDataColumn(column));

  if (waiting) {
    return (
      <div aria-hidden="true">
        {SKELETON_ROWS.map((row) => (
          <div key={row} className={CARD}>
            <Skeleton className="h-4 w-1/2" />
            <Skeleton />
            <Skeleton className="w-4/5" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      {onSort && (
        <SortSheet
          columns={columns.filter(isDataColumn)}
          sort={sort}
          onSort={onSort}
        />
      )}
      <ul aria-label={caption}>
        {rows.map((row) => (
          <li key={rowKey(row)} className={CARD}>
            <div className="text-[15px] font-medium wrap-anywhere">
              {title.cell(row)}
            </div>
            <Pairs columns={others} read={(column) => column.cell(row)} />
            {buttons.map((column) => (
              <div
                key={column.id}
                className="flex flex-wrap gap-2 max-md:[&>a]:h-11 max-md:[&>button]:h-11"
              >
                {column.cell(row)}
              </div>
            ))}
          </li>
        ))}
        {totals && (
          <li className={`${CARD} font-semibold`}>
            {totals[title.id]}
            <Pairs columns={others} read={(column) => totals[column.id]} />
          </li>
        )}
      </ul>
    </>
  );
}
