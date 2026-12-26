import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { cn } from '@/lib/utils';

interface SegmentedProps<Value extends string> {
  /** O nome do grupo, para o leitor de tela. */
  label: string;
  options: readonly { value: Value; label: string; icon?: IconName }[];
  value: Value;
  onChange: (value: Value) => void;
  size?: 'md' | 'sm';
  disabled?: boolean;
  /** Muitas opções: passam para a linha de baixo quando não cabem. */
  wrap?: boolean;
  className?: string;
}

/** Botões colados, com um escolhido: o modo de ver, um filtro curto. */
export function Segmented<Value extends string>({
  label,
  options,
  value,
  onChange,
  size = 'md',
  disabled,
  wrap = false,
  className,
}: SegmentedProps<Value>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'inline-flex max-w-full overflow-hidden border border-button-secondary-border',
        size === 'md' ? 'rounded-lg' : 'rounded-[9px]',
        wrap && 'flex-wrap',
        className,
      )}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'border-button-secondary-border disabled:cursor-not-allowed disabled:opacity-(--button-disabled-opacity) focus-visible:-outline-offset-2 max-md:min-h-11 max-md:flex-auto',
              size === 'md'
                ? 'min-h-[38px] px-3.5 text-sm'
                : 'min-h-8 px-3 text-[13px]',
              // As bordas da ponta ficam debaixo da borda do grupo.
              wrap
                ? '-mt-px -ml-px min-h-[39px] border-t border-l max-md:min-h-[45px]'
                : 'border-l first:border-l-0',
              on
                ? 'bg-surface-active font-semibold text-nav-active-text'
                : 'bg-button-secondary font-medium text-label hover:bg-[image:linear-gradient(var(--nav-hover),var(--nav-hover))]',
            )}
          >
            {option.icon ? (
              <span className="inline-flex items-center gap-1.5">
                <Icon name={option.icon} size={16} />
                {option.label}
              </span>
            ) : (
              option.label
            )}
          </button>
        );
      })}
    </div>
  );
}
