import { useId } from 'react';
import { Icon } from '@/components/icon';
import { categoryOf } from '@/lib/notifications/notification-categories';
import type { CategoryKey } from '@/lib/notifications/notification-categories';
import type { NotificationTab } from '@/lib/notifications/notifications-api';
import { cn } from '@/lib/utils';
import {
  focusTab,
  hasFilters,
  isPeriodInverted,
  NO_FILTERS,
  PANEL_ID,
  tabId,
} from './list-filters';
import type { Filters } from './list-filters';

const TABS: { key: NotificationTab; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'unread', label: 'Não lidos' },
  { key: 'read', label: 'Lidos' },
  { key: 'snoozed', label: 'Adiados' },
];

interface CountProps {
  on: boolean;
  className?: string;
  children: number;
}

function Count({ on, className, children }: CountProps) {
  return (
    <span
      className={cn(
        'inline-flex h-5 min-w-[22px] items-center justify-center rounded-full px-1.5 text-xs font-semibold',
        on
          ? 'bg-brand text-brand-foreground'
          : 'bg-tag-neutral-bg text-tag-neutral-text',
        className,
      )}
    >
      {children}
    </span>
  );
}

interface TabsProps {
  tab: NotificationTab;
  counts?: Record<NotificationTab, number>;
  onChange: (tab: NotificationTab) => void;
}

/** As abas por situação. As setas do teclado andam entre elas. */
export function NotificationTabs({ tab, counts, onChange }: TabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Avisos por situação"
      className="flex flex-wrap gap-1 border-b border-surface-border"
    >
      {TABS.map(({ key, label }, index) => {
        const on = key === tab;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            id={tabId(key)}
            aria-selected={on}
            aria-controls={PANEL_ID}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(key)}
            onKeyDown={(event) => {
              const step =
                event.key === 'ArrowRight'
                  ? 1
                  : event.key === 'ArrowLeft'
                    ? -1
                    : 0;
              if (step === 0) return;
              event.preventDefault();
              const next = TABS[(index + step + TABS.length) % TABS.length].key;
              onChange(next);
              focusTab(next);
            }}
            className={cn(
              'inline-flex h-11 items-center gap-2 px-2.5 text-sm whitespace-nowrap -outline-offset-2 hover:text-link md:px-3.5',
              on
                ? 'font-semibold text-link shadow-[inset_0_-2px_0_var(--tab-active)]'
                : 'font-medium text-nav-text',
            )}
          >
            {label}
            {counts && <Count on={on}>{counts[key]}</Count>}
          </button>
        );
      })}
    </div>
  );
}

const DATE_INPUT =
  'h-10 w-full min-w-0 rounded-lg border border-input-border bg-surface-input px-3 text-base text-foreground focus:border-focus-ring focus:outline-2 focus:outline-offset-1 focus:outline-focus-ring md:text-[15px]';

interface FiltersProps {
  value: Filters;
  categories: CategoryKey[];
  counts?: Record<string, number>;
  onChange: (value: Filters) => void;
}

/** A busca, o período e o tipo. Filtram na hora, sem botão. */
export function NotificationFilters({
  value,
  categories,
  counts,
  onChange,
}: FiltersProps) {
  const id = useId();
  const change = (next: Partial<Filters>) => onChange({ ...value, ...next });
  const total =
    counts && Object.values(counts).reduce((sum, count) => sum + count, 0);
  const pills = [
    { key: '', label: 'Todos os tipos', count: total },
    ...categories.map((key) => ({
      key,
      label: categoryOf(key).label,
      count: counts && (counts[key] ?? 0),
    })),
  ];

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex h-10 max-w-[440px] flex-[1_1_300px] items-center gap-2 rounded-lg border border-input-border bg-surface-input px-3 text-subtle focus-within:border-focus-ring focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus-ring max-md:max-w-none max-md:basis-full">
          <Icon name="search" size={16} strokeWidth={2} />
          <span className="sr-only">Buscar nos avisos</span>
          <input
            type="search"
            value={value.search}
            maxLength={100}
            placeholder="Buscar no título ou no texto do aviso"
            onChange={(event) => change({ search: event.target.value })}
            className="min-w-0 flex-1 bg-transparent text-base text-ellipsis text-foreground outline-none placeholder:text-placeholder md:text-sm"
          />
        </label>
        {(
          [
            ['from', 'Desde'],
            ['to', 'Até'],
          ] as const
        ).map(([key, label]) => (
          <div
            key={key}
            className="flex flex-col gap-1.5 max-md:min-w-0 max-md:flex-1 md:w-[168px]"
          >
            <label htmlFor={`${id}-${key}`} className="text-[13px] font-medium">
              {label}
            </label>
            <input
              id={`${id}-${key}`}
              type="date"
              value={value[key]}
              max="9999-12-31"
              onChange={(event) => change({ [key]: event.target.value })}
              className={DATE_INPUT}
            />
          </div>
        ))}
        {hasFilters(value) && (
          <button
            type="button"
            onClick={() => onChange(NO_FILTERS)}
            className="h-10 px-1.5 text-sm font-medium whitespace-nowrap text-link hover:underline"
          >
            Limpar filtros
          </button>
        )}
      </div>
      {isPeriodInverted(value) && (
        <span role="alert" className="text-[13px] font-medium text-error-text">
          A data de início é depois da data final. Ajuste o período; por
          enquanto, ele não filtra.
        </span>
      )}
      <div className="flex items-start gap-2.5">
        <span
          id={`${id}-type`}
          className="flex-none text-[13px] leading-[34px] font-medium text-label"
        >
          Tipo
        </span>
        <div
          role="group"
          aria-labelledby={`${id}-type`}
          className="flex min-w-0 flex-1 flex-wrap gap-2"
        >
          {pills.map(({ key, label, count }) => {
            const on = key === value.category;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => change({ category: key })}
                className={cn(
                  'inline-flex h-[34px] items-center gap-2 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap',
                  count !== undefined && 'pr-1.5',
                  on
                    ? 'border-brand bg-surface-active text-info-text'
                    : 'border-button-secondary-border bg-button-secondary text-foreground hover:bg-[image:linear-gradient(var(--nav-hover),var(--nav-hover))]',
                )}
              >
                {label}
                {count !== undefined && (
                  <Count on={on} className="h-[22px] min-w-6 px-[7px]">
                    {count}
                  </Count>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
