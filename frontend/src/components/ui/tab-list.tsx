import { useLayoutEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { panelId, tabId } from './tab-panel';

interface TabListProps<Id extends string> {
  label: string;
  tabs: readonly { id: Id; label: string }[];
  current: Id;
  onChange: (id: Id) => void;
  /** Numa linha só, que rola para o lado quando não cabe. */
  scrolls?: boolean;
}

/** As abas de uma tela. As setas do teclado andam entre elas. */
export function TabList<Id extends string>({
  label,
  tabs,
  current,
  onChange,
  scrolls = false,
}: TabListProps<Id>) {
  const listRef = useRef<HTMLDivElement>(null);
  // A aba aberta fica à vista, sem mexer na rolagem da tela.
  useLayoutEffect(() => {
    const list = listRef.current;
    const tab = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!scrolls || !list || !tab) return;
    const start = tab.offsetLeft - list.offsetLeft;
    const end = start + tab.offsetWidth;
    if (start < list.scrollLeft) list.scrollLeft = start;
    else if (end > list.scrollLeft + list.clientWidth) {
      list.scrollLeft = end - list.clientWidth;
    }
  }, [scrolls, current]);
  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      className={cn(
        'flex gap-1',
        scrolls
          ? 'min-w-0 overflow-x-auto'
          : 'flex-wrap border-b border-surface-border',
      )}
    >
      {tabs.map(({ id, label: name }, index) => {
        const on = id === current;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            id={tabId(id)}
            aria-selected={on}
            aria-controls={on ? panelId(id) : undefined}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(id)}
            onKeyDown={(event) => {
              const last = tabs.length - 1;
              const next = {
                ArrowRight: index === last ? 0 : index + 1,
                ArrowLeft: index === 0 ? last : index - 1,
                Home: 0,
                End: last,
              }[event.key];
              if (next === undefined) return;
              event.preventDefault();
              onChange(tabs[next].id);
              document.getElementById(tabId(tabs[next].id))?.focus();
            }}
            className={cn(
              'inline-flex h-11 flex-none items-center border-b-2 px-3 text-sm whitespace-nowrap focus-visible:-outline-offset-2',
              scrolls ? 'md:h-[46px]' : '-mb-px md:h-10',
              on
                ? 'border-tab-active text-nav-active-text'
                : 'border-transparent text-subtle hover:text-foreground',
              scrolls
                ? on
                  ? 'font-medium'
                  : 'text-label'
                : on
                  ? 'font-semibold'
                  : 'font-medium',
            )}
          >
            {name}
          </button>
        );
      })}
    </div>
  );
}
