import { useController } from 'react-hook-form';
import type { FieldPath, FieldValues } from 'react-hook-form';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { cn } from '@/lib/utils';
import { Field } from './field';
import type { BaseFieldProps } from './field';

interface NumberStepperFieldProps<
  Values extends FieldValues,
  Name extends FieldPath<Values>,
  Output,
> extends BaseFieldProps<Values, Name, Output> {
  min: number;
  max: number;
  /** O que se conta, ao lado do campo. */
  unit: (value: number) => string;
  /** Os nomes dos dois botões e do grupo, para o leitor de tela. */
  labels: { group: string; less: string; more: string };
  /** Aparece na hora, sem esperar o envio. */
  invalidMessage: string;
}

/** Uma quantidade, com menos e mais. O campo guarda o texto, só com números. */
export function NumberStepperField<
  Values extends FieldValues,
  Name extends FieldPath<Values>,
  Output,
>({
  control,
  name,
  disabled,
  label,
  optional,
  hint,
  className,
  min,
  max,
  unit,
  labels,
  invalidMessage,
}: NumberStepperFieldProps<Values, Name, Output>) {
  const { field } = useController({ control, name, disabled });
  const text = String(field.value ?? '');
  const value = Number(text);
  const isValid = text !== '' && value >= min && value <= max;
  const step = (icon: IconName, to: number, name: string) => {
    const blocked = to < min || to > max;
    return (
      <button
        type="button"
        aria-label={name}
        aria-disabled={blocked || undefined}
        disabled={field.disabled}
        onClick={() => !blocked && field.onChange(String(to))}
        className={cn(
          'flex w-11 flex-none items-center justify-center bg-surface-raised text-link -outline-offset-2 hover:bg-surface-hover',
          blocked && 'cursor-not-allowed text-placeholder',
        )}
      >
        <Icon name={icon} strokeWidth={2} />
      </button>
    );
  };
  return (
    <Field
      {...{ label, optional, hint, className }}
      error={isValid ? undefined : invalidMessage}
    >
      {(attributes) => (
        <div className="flex items-center gap-2.5">
          <div
            role="group"
            aria-label={labels.group}
            className={cn(
              'inline-flex h-12 items-stretch overflow-hidden rounded-lg border border-input-border bg-surface-input md:h-(--control-height,2.5rem)',
              !isValid && 'border-input-border-error',
            )}
          >
            {step('minus', (isValid ? value : min) - 1, labels.less)}
            <input
              {...attributes}
              {...field}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={text}
              onChange={({ target }) => {
                const digits = target.value
                  .replace(/\D/g, '')
                  .replace(/^0+(?=\d)/, '')
                  .slice(0, String(max).length);
                field.onChange(digits);
              }}
              className="w-16 min-w-0 border-x border-surface-border bg-transparent px-1.5 text-center text-base font-semibold -outline-offset-2 focus:outline-2 focus:outline-focus-ring"
            />
            {step('plus', (isValid ? value : min) + 1, labels.more)}
          </div>
          <span className="text-sm text-label">
            {unit(isValid ? value : 0)}
          </span>
        </div>
      )}
    </Field>
  );
}
