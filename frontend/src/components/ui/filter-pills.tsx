import { cn } from '@/lib/utils';

/** Um número pequeno dentro de uma aba ou de uma pílula. */
export function Count({
  on,
  className,
  children,
}: {
  on: boolean;
  className?: string;
  children: number;
}) {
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

interface FilterPillsProps<Value extends string> {
  /** O nome do grupo, para o leitor de tela. */
  label?: string;
  /** O id do texto que já dá nome ao grupo. */
  labelledBy?: string;
  options: readonly { value: Value; label: string; count?: number }[];
  value: Value;
  onChange: (value: Value) => void;
  className?: string;
}

/** As pílulas de um filtro, com uma escolhida e quantos há em cada. */
export function FilterPills<Value extends string>({
  label,
  labelledBy,
  options,
  value,
  onChange,
  className,
}: FilterPillsProps<Value>) {
  return (
    <div
      role="group"
      aria-label={label}
      aria-labelledby={labelledBy}
      className={cn('flex min-w-0 flex-wrap gap-2', className)}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex h-[34px] items-center gap-2 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap',
              option.count !== undefined && 'pr-1.5',
              on
                ? 'border-brand bg-surface-active text-info-text'
                : 'border-button-secondary-border bg-button-secondary text-foreground hover:bg-[image:linear-gradient(var(--nav-hover),var(--nav-hover))]',
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <Count on={on} className="h-[22px] min-w-6 px-[7px]">
                {option.count}
              </Count>
            )}
          </button>
        );
      })}
    </div>
  );
}
