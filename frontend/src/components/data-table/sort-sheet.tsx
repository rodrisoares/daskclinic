import { useCallback, useState } from 'react';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/lib/utils';
import type { Sort } from './sort';

interface SortSheetProps {
  columns: { id: string; header: string }[];
  sort: Sort | undefined;
  onSort: (column: string) => void;
}

const DIRECTIONS = {
  asc: { arrow: '↑', label: 'crescente' },
  desc: { arrow: '↓', label: 'decrescente' },
};

/**
 * O "Ordenar por" dos cartões, que não têm títulos para tocar. Funciona como
 * eles: um toque ordena em ordem crescente, e outro na mesma coluna inverte. A
 * folha continua aberta, para dar para inverter.
 */
export function SortSheet({ columns, sort, onSort }: SortSheetProps) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const current = columns.find((column) => column.id === sort?.column);

  return (
    <div className="flex border-b border-overlay-divider px-4 py-2.5">
      <Button
        variant="secondary"
        size="md"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="min-w-0 flex-initial max-md:h-11"
      >
        <Icon name="sort" size={16} />
        <span className="min-w-0 truncate">
          Ordenar por{current && `: ${current.header}`}
        </span>
        {current && sort && (
          <>
            <span aria-hidden="true">{DIRECTIONS[sort.direction].arrow}</span>
            <span className="sr-only">
              , ordem {DIRECTIONS[sort.direction].label}
            </span>
          </>
        )}
      </Button>
      <Modal
        open={open}
        onClose={close}
        title="Ordenar por"
        subtitle="Toque de novo para inverter a ordem."
        width={420}
      >
        <ul className="-mx-2 flex flex-col">
          {columns.map((column) => {
            const direction =
              column.id === sort?.column ? sort.direction : undefined;
            return (
              <li key={column.id}>
                <button
                  type="button"
                  aria-pressed={direction !== undefined}
                  onClick={() => onSort(column.id)}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] -outline-offset-2',
                    direction
                      ? 'bg-surface-active font-medium text-nav-active-text'
                      : 'hover:bg-nav-hover',
                  )}
                >
                  <span className="min-w-0 flex-1">{column.header}</span>
                  {direction && (
                    <>
                      <span aria-hidden="true">
                        {DIRECTIONS[direction].arrow}
                      </span>
                      <span className="sr-only">
                        , ordem {DIRECTIONS[direction].label}
                      </span>
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </Modal>
    </div>
  );
}
