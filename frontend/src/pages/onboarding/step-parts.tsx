import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import { CHECK } from '@/components/form/control-styles';
import { FieldError } from '@/components/form/field';

/** Uma escolha entre cartões, com uma linha de explicação em cada um. */
export function OptionCards<Value extends string>({
  name,
  label,
  options,
  value,
  error,
  className,
  onChange,
}: {
  name: string;
  label: string;
  options: { value: Value; label: string; detail: string }[];
  value: Value | null;
  error?: string;
  className: string;
  onChange: (value: Value) => void;
}) {
  return (
    <fieldset
      role="radiogroup"
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${name}-error` : undefined}
      className="flex min-w-0 flex-col gap-2.5"
    >
      <legend className="sr-only">{label}</legend>
      <div className={className}>
        {options.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-start gap-3 rounded-xl border border-button-secondary-border bg-surface px-4 py-3.5 dark:not-has-checked:border-input-border/60 hover:border-brand has-checked:border-brand has-checked:bg-info-soft has-checked:inset-ring has-checked:inset-ring-brand"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className={CHECK}
            />
            <span className="flex min-w-0 flex-col gap-[3px]">
              <span className="text-[15px] font-medium">{option.label}</span>
              <span className="text-[13px] leading-[1.45] text-label">
                {option.detail}
              </span>
            </span>
          </label>
        ))}
      </div>
      <FieldError id={`${name}-error`} message={error} />
    </fieldset>
  );
}

/** Uma nota cinza, com um símbolo. */
export const PlainNote = ({
  icon = 'info',
  live = false,
  children,
}: {
  icon?: 'info' | 'patients';
  live?: boolean;
  children: ReactNode;
}) => (
  <div
    role="note"
    aria-live={live ? 'polite' : undefined}
    className="flex items-start gap-2.5 rounded-xl border border-surface-border bg-surface-raised px-3.5 py-3 text-sm leading-normal text-label"
  >
    <Icon name={icon} size={18} strokeWidth={2} className="mt-px flex-none" />
    <div className="min-w-0 flex-1">{children}</div>
  </div>
);
