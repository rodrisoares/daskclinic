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
}

function HeaderCell<Row>({ column, sort, onSort }: HeaderProps<Row>) {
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
        alignment(column),
      )}
    >
      {sortable ? (
        <button
          type="button"
          onClick={() => onSort(column.id)}
          className="inline-flex min-h-8 items-center rounded-xs hover:text-link"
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

function cellStyle<Row>(column: Column<Row>): string {
  return cn(
    CELL,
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
}: ViewProps<Row>) {
  return (
    <table className="w-full border-separate border-spacing-0">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          {columns.map((column) => (
            <HeaderCell key={column.id} {...{ column, sort, onSort }} />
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
                      className={cellStyle(column)}
                    >
                      {column.cell(row)}
                    </th>
                  ) : (
                    <td key={column.id} className={cellStyle(column)}>
                      {column.kind === 'actions' ? (
                        <div className="flex flex-wrap justify-end gap-2">
                          {column.cell(row)}
                        </div>
                      ) : (
                        column.cell(row)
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
