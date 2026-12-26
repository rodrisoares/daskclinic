import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { columnHeader, isDataColumn } from './columns';
import type { Column } from './columns';
import type { Sort } from './sort';
import { SKELETON_ROWS } from './view-props';
import type { ViewProps } from './view-props';

function alignment<Row>(column: Column<Row>): string {
  const right = isDataColumn(column)
    ? column.align === 'right'
    : column.kind === 'actions';
  return right ? 'text-right' : 'text-left';
}

const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const;
const ARROWS = { asc: '↑', desc: '↓' } as const;

interface HeaderProps<Row> {
  column: Column<Row>;
  sort: Sort | undefined;
  onSort: ((column: string) => void) | undefined;
  dense?: boolean;
}

function HeaderCell<Row>({ column, sort, onSort, dense }: HeaderProps<Row>) {
  const sortable = isDataColumn(column) && onSort !== undefined;
  const direction = sort?.column === column.id ? sort.direction : undefined;
  return (
    <th
      scope="col"
      aria-sort={
        sortable ? (direction ? ARIA_SORT[direction] : 'none') : undefined
      }
      style={{ width: column.width }}
      className={cn(
        'h-10 border-b border-surface-border bg-surface-raised px-3 text-[13px] font-semibold whitespace-nowrap text-label',
        dense && 'px-2 leading-[1.3] whitespace-normal first:pl-4 last:pr-4',
        alignment(column),
      )}
    >
      {sortable ? (
        <button
          type="button"
          onClick={() => onSort(column.id)}
          className={cn(
            'inline-flex min-h-8 items-center rounded-xs hover:text-link',
            dense && alignment(column),
          )}
        >
          {column.header}
          <span
            aria-hidden="true"
            className={cn(
              'ml-1 text-xs leading-none',
              !direction && 'text-sort-idle',
            )}
          >
            {direction ? ARROWS[direction] : '↕'}
          </span>
        </button>
      ) : (
        columnHeader(column)
      )}
    </th>
  );
}

const CELL =
  'border-b border-overlay-divider px-3 py-2.5 align-middle text-sm font-normal';

function cellStyle<Row>(column: Column<Row>, dense?: boolean): string {
  return cn(
    CELL,
    dense && 'px-2 align-top text-[13px] first:pl-4 last:pr-4',
    alignment(column),
    isDataColumn(column) &&
      column.align === 'right' &&
      'whitespace-nowrap tabular-nums',
  );
}

/** A tabela do computador. */
export function TableView<Row>({
  caption,
  columns,
  rows,
  rowKey,
  totals,
  waiting,
  sort,
  onSort,
  dense,
}: ViewProps<Row>) {
  return (
    <table className="w-full border-separate border-spacing-0">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          {columns.map((column) => (
            <HeaderCell key={column.id} {...{ column, sort, onSort, dense }} />
          ))}
        </tr>
      </thead>
      <tbody>
        {waiting
          ? SKELETON_ROWS.map((row) => (
              <tr key={row} aria-hidden="true">
                {columns.map((column) => (
                  <td key={column.id} className={cn(CELL, 'h-[53px]')}>
                    <Skeleton
                      className={cn(
                        'w-3/4',
                        alignment(column) === 'text-right' && 'ml-auto w-1/2',
                      )}
                    />
                  </td>
                ))}
              </tr>
            ))
          : rows.map((row) => (
              <tr key={rowKey(row)} className="hover:bg-surface-hover">
                {columns.map((column, index) =>
                  index === 0 && isDataColumn(column) ? (
                    <th
                      key={column.id}
                      scope="row"
                      className={cellStyle(column, dense)}
                    >
                      {column.cell(row)}
                    </th>
                  ) : (
                    <td key={column.id} className={cellStyle(column, dense)}>
                      {column.kind === 'actions' ? (
                        <div
                          className={cn(
                            'flex flex-wrap justify-end',
                            // A linha fica da altura do texto, e não do botão.
                            dense ? '-my-2 gap-x-1' : 'gap-2',
                          )}
                        >
                          {column.cell(row)}
                        </div>
                      ) : (
                        (column.cell(row) ??
                        (isDataColumn(column) && column.dash && (
                          <span className="text-subtle">—</span>
                        )))
                      )}
                    </td>
                  ),
                )}
              </tr>
            ))}
      </tbody>
      {totals && !waiting && (
        <tfoot>
          <tr>
            {columns.map((column) => (
              <td
                key={column.id}
                className={cn(cellStyle(column), 'border-b-0 font-semibold')}
              >
                {totals[column.id]}
              </td>
            ))}
          </tr>
        </tfoot>
      )}
    </table>
  );
}
