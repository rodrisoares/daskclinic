import { cn } from '@/lib/utils';

/** As etapas em sequência, com a atual marcada e as feitas em verde. */
export function StepList({
  label,
  steps,
  current,
  className,
}: {
  label: string;
  steps: string[];
  /** A posição da atual, a partir de 0. */
  current: number;
  className?: string;
}) {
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
