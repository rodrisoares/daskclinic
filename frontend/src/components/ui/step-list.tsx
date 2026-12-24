import { Icon } from '@/components/icon';
import { cn } from '@/lib/utils';

interface StepListProps {
  label: string;
  steps: string[];
  /** A posição da atual, a partir de 0. */
  current: number;
  className?: string;
}

/** As mesmas etapas ligadas por uma linha, que ocupam a largura toda. */
export function StepLine({ label, steps, current, className }: StepListProps) {
  return (
    <ol
      aria-label={label}
      className={cn('flex items-center gap-1 md:gap-2', className)}
    >
      {steps.map((name, index) => {
        const isDone = index < current;
        const isLast = index === steps.length - 1;
        return (
          <li
            key={name}
            aria-current={index === current ? 'step' : undefined}
            className={cn(
              'flex min-w-0 items-center gap-1 text-[13px] leading-[1.3] font-medium @min-[296px]:whitespace-nowrap md:gap-2',
              !isLast && 'flex-auto',
              index === current && 'font-semibold text-nav-active-text',
              index > current && 'text-subtle',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-7 flex-none items-center justify-center rounded-full border-2 text-[13px] font-semibold',
                index === current
                  ? 'border-brand bg-brand text-brand-foreground'
                  : isDone
                    ? 'border-success-soft-border bg-tag-success-bg text-tag-success-text'
                    : 'border-button-secondary-border bg-surface',
              )}
            >
              {isDone ? (
                <Icon name="check" size={14} strokeWidth={3} />
              ) : (
                index + 1
              )}
            </span>
            {name}
            {isDone && <span className="sr-only">, feita</span>}
            {!isLast && (
              <span
                aria-hidden="true"
                className={cn(
                  'h-0.5 min-w-2 flex-1 rounded-full',
                  isDone ? 'bg-success-soft-border' : 'bg-surface-border',
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** As etapas em sequência, com a atual marcada e as feitas em verde. */
export function StepList({ label, steps, current, className }: StepListProps) {
  return (
    <ol aria-label={label} className={cn('flex flex-wrap gap-1.5', className)}>
      {steps.map((name, index) => (
        <li
          key={name}
          aria-current={index === current ? 'step' : undefined}
          className={cn(
            'flex items-center gap-2 rounded-full py-[5px] pr-3 pl-[5px] text-[13px]',
            index === current &&
              'bg-tag-info-bg font-semibold text-tag-info-text',
            index < current && 'bg-tag-success-bg text-tag-success-text',
            index > current && 'bg-tag-neutral-bg text-subtle',
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              'flex size-[22px] items-center justify-center rounded-full text-xs font-bold',
              index === current
                ? 'bg-brand text-brand-foreground'
                : 'bg-surface',
            )}
          >
            {index + 1}
          </span>
          {name}
          {index < current && <span className="sr-only">, feita</span>}
        </li>
      ))}
    </ol>
  );
}
