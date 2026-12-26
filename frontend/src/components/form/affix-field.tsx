import type { ComponentProps, ReactNode } from 'react';
import { useController } from 'react-hook-form';
import type { FieldPath, FieldValues } from 'react-hook-form';
import { cn } from '@/lib/utils';
import { Field } from './field';
import type { BaseFieldProps } from './field';

const AFFIX = 'flex-none text-sm whitespace-nowrap text-subtle';

/** A caixa de um campo com um texto fixo antes ou depois, como "dias". */
export function AffixBox({
  prefix,
  suffix,
  className,
  ...input
}: Omit<ComponentProps<'input'>, 'prefix'> & {
  prefix?: string;
  suffix?: string;
}) {
  return (
    <span
      className={cn(
        'flex h-12 w-full items-center overflow-hidden rounded-lg border border-input-border bg-surface-input focus-within:border-focus-ring focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus-ring has-disabled:bg-input-disabled has-aria-invalid:border-input-border-error md:h-10',
        className,
      )}
    >
      {prefix && <span className={cn(AFFIX, 'pl-3')}>{prefix}</span>}
      <input
        type="text"
        autoComplete="off"
        {...input}
        className={cn(
          'h-full w-full min-w-0 bg-transparent px-3 text-base text-foreground outline-none disabled:cursor-not-allowed disabled:text-subtle disabled:opacity-100 md:text-[15px]',
          prefix && 'pl-1.5',
        )}
      />
      {suffix && <span className={cn(AFFIX, 'pr-3')}>{suffix}</span>}
    </span>
  );
}

/** Um campo de uma linha com um texto fixo colado nele. */
export function AffixField<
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
  details,
  clean = (text) => text,
  ...box
}: BaseFieldProps<Values, Name, Output> &
  Pick<
    ComponentProps<typeof AffixBox>,
    | 'prefix'
    | 'suffix'
    | 'inputMode'
    | 'maxLength'
    | 'autoCapitalize'
    | 'placeholder'
  > & {
    details?: ReactNode;
    /** Tira do que foi digitado o que não faz parte do valor. */
    clean?: (text: string) => string;
  }) {
  const { field, fieldState } = useController({ control, name, disabled });
  return (
    <Field
      {...{ label, optional, hint, className, details }}
      error={fieldState.error?.message}
    >
      {(attributes) => (
        <AffixBox
          {...attributes}
          {...field}
          {...box}
          spellCheck={false}
          onChange={({ target }) => field.onChange(clean(target.value))}
        />
      )}
    </Field>
  );
}
