import { useId } from 'react';
import type { ReactNode } from 'react';
import { OptionalMark } from '@/components/form/field';
import { cn } from '@/lib/utils';

const ON_TONES = {
  brand: 'border-brand bg-surface-active text-info-text',
  danger: 'border-error bg-tag-danger-bg text-tag-danger-text',
  warning: 'border-warning bg-tag-warning-bg text-tag-warning-text',
};

export type ChoiceTone = keyof typeof ON_TONES;

/** Um botão que liga e desliga, numa fileira. */
export function ChoiceChip({
  on,
  tone = 'brand',
  square = false,
  onClick,
  children,
}: {
  on: boolean;
  tone?: ChoiceTone;
  /** O das origens, com o canto menos redondo. */
  square?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'min-h-[34px] border px-3 text-left text-[13px] font-medium wrap-anywhere max-md:min-h-11',
        square ? 'rounded-lg px-3.5' : 'rounded-[17px] max-md:rounded-[22px]',
        on
          ? ON_TONES[tone]
          : 'border-button-secondary-border bg-button-secondary text-foreground hover:bg-[image:linear-gradient(var(--nav-hover),var(--nav-hover))]',
      )}
    >
      {children}
    </button>
  );
}

/** A fileira de botões de uma pergunta, com o nome dela em cima. */
export function ChoiceGroup({
  label,
  hideLabel = false,
  optional = false,
  children,
}: {
  label: string;
  hideLabel?: boolean;
  optional?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div
      role="group"
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-2"
    >
      <span
        id={id}
        className={hideLabel ? 'sr-only' : 'text-sm font-medium text-label'}
      >
        {label}
        {optional && <OptionalMark />}
      </span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}
