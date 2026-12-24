import { cn } from '@/lib/utils';
import { panelId, tabId } from './tab-panel';

interface TabListProps<Id extends string> {
  label: string;
  tabs: readonly { id: Id; label: string }[];
  current: Id;
  onChange: (id: Id) => void;
}

/** As abas de uma tela. As setas do teclado andam entre elas. */
export function TabList<Id extends string>({
  label,
  tabs,
  current,
  onChange,
}: TabListProps<Id>) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex flex-wrap gap-1 border-b border-surface-border"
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
              '-mb-px inline-flex h-11 items-center border-b-2 px-3 text-sm whitespace-nowrap focus-visible:-outline-offset-2 md:h-10',
              on
                ? 'border-tab-active font-semibold text-nav-active-text'
                : 'border-transparent font-medium text-subtle hover:text-foreground',
            )}
          >
            {name}
          </button>
        );
      })}
    </div>
  );
}
