import { useId } from 'react';
import type { ReactNode } from 'react';
import { useController } from 'react-hook-form';
import type { FieldPath, FieldValues } from 'react-hook-form';
import { Icon } from '@/components/icon';
import { cn } from '@/lib/utils';
import { CHECK, CONTROL } from './control-styles';
import { Field, FieldError, FieldHint, OptionalMark } from './field';
import type { BaseFieldProps } from './field';

export interface FieldOption {
  value: string;
  label: string;
  /** Uma linha menor embaixo, só na escolha única. */
  detail?: string;
  disabled?: boolean;
}

interface OptionsFieldProps<
  Values extends FieldValues,
  Name extends FieldPath<Values>,
  Output,
> extends BaseFieldProps<Values, Name, Output> {
  options: FieldOption[];
}

/** Lista suspensa. É a do aparelho, que no celular abre a roda de opções. */
export function SelectField<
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
  options,
  placeholder = 'Escolha',
}: OptionsFieldProps<Values, Name, Output> & { placeholder?: string }) {
  const { field, fieldState } = useController({ control, name, disabled });
  return (
    <Field
      {...{ label, optional, hint, className }}
      error={fieldState.error?.message}
    >
      {(attributes) => (
        <div className="relative">
          <select
            {...attributes}
            {...field}
            className={cn(
              CONTROL,
              'cursor-pointer appearance-none truncate pr-9 [&>option]:bg-surface-overlay',
            )}
          >
            <option value="">{placeholder}</option>
            {options.map((option) => (
              <option
                key={option.value}
                value={option.value}
                disabled={option.disabled}
              >
                {option.label}
              </option>
            ))}
          </select>
          <Icon
            name="chevronDown"
            size={16}
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-subtle"
          />
        </div>
      )}
    </Field>
  );
}

/** Escolha única, com as opções à vista. */
export function RadioField<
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
  options,
}: OptionsFieldProps<Values, Name, Output>) {
  const id = useId();
  const {
    field: { ref: fieldRef, ...field },
    fieldState,
  } = useController({ control, name, disabled });
  const error = fieldState.error?.message;
  return (
    <fieldset
      role="radiogroup"
      aria-invalid={error ? true : undefined}
      aria-describedby={
        [hint && `${id}-hint`, error && `${id}-error`]
          .filter(Boolean)
          .join(' ') || undefined
      }
      className={cn('flex min-w-0 flex-col gap-2', className)}
    >
      <legend className="mb-2 text-sm font-medium text-label">
        {label}
        {optional && <OptionalMark />}
      </legend>
      {options.map((option, index) => (
        <label
          key={option.value}
          className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg border border-input-border px-3 py-2.5 text-sm has-checked:border-brand has-checked:bg-surface-active has-disabled:cursor-not-allowed has-disabled:opacity-(--button-disabled-opacity) md:min-h-10"
        >
          <input
            type="radio"
            ref={index === 0 ? fieldRef : undefined}
            name={`${id}-${field.name}`}
            value={option.value}
            checked={field.value === option.value}
            disabled={field.disabled || option.disabled}
            onChange={() => field.onChange(option.value)}
            onBlur={field.onBlur}
            className={CHECK}
          />
          <span className="flex min-w-0 flex-col gap-0.5">
            {option.label}
            {option.detail && (
              <span className="text-xs text-subtle">{option.detail}</span>
            )}
          </span>
        </label>
      ))}
      {hint && <FieldHint id={`${id}-hint`}>{hint}</FieldHint>}
      <FieldError id={`${id}-error`} message={error} />
    </fieldset>
  );
}

/** Uma caixa de marcar, com o texto ao lado. */
export function CheckboxField<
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
}: Omit<BaseFieldProps<Values, Name, Output>, 'label'> & {
  /** Pode ter links: o clique neles não marca a caixa. */
  label: ReactNode;
}) {
  const id = useId();
  const {
    field: { ref: fieldRef, ...field },
    fieldState,
  } = useController({ control, name, disabled });
  const error = fieldState.error?.message;
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label className="flex min-h-11 cursor-pointer items-start gap-2.5 py-2 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-(--button-disabled-opacity) md:min-h-9">
        <input
          type="checkbox"
          ref={fieldRef}
          name={field.name}
          checked={Boolean(field.value)}
          disabled={field.disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [hint && `${id}-hint`, error && `${id}-error`]
              .filter(Boolean)
              .join(' ') || undefined
          }
          onChange={(event) => field.onChange(event.target.checked)}
          onBlur={field.onBlur}
          className={CHECK}
        />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span>
            {label}
            {optional && <OptionalMark />}
          </span>
          {hint && <FieldHint id={`${id}-hint`}>{hint}</FieldHint>}
        </span>
      </label>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

/** A chave de liga e desliga, com o texto à esquerda. */
export function SwitchField<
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
}: BaseFieldProps<Values, Name, Output>) {
  const id = useId();
  const {
    field: { ref: fieldRef, ...field },
    fieldState,
  } = useController({ control, name, disabled });
  const on = Boolean(field.value);
  const error = fieldState.error?.message;
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <div className="flex min-h-11 items-center gap-3 md:min-h-9">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <label htmlFor={id} className="cursor-pointer text-sm font-medium">
            {label}
            {optional && <OptionalMark />}
          </label>
          {hint && <FieldHint id={`${id}-hint`}>{hint}</FieldHint>}
        </span>
        <button
          type="button"
          role="switch"
          id={id}
          ref={fieldRef}
          aria-checked={on}
          aria-describedby={
            [hint && `${id}-hint`, error && `${id}-error`]
              .filter(Boolean)
              .join(' ') || undefined
          }
          disabled={field.disabled}
          onClick={() => field.onChange(!on)}
          onBlur={field.onBlur}
          className={cn(
            'relative h-6 w-[42px] flex-none rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-(--button-disabled-opacity) motion-reduce:transition-none',
            on ? 'bg-brand' : 'bg-switch-off',
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              'absolute top-0.5 left-0.5 size-5 rounded-full bg-switch-thumb shadow-switch transition-transform motion-reduce:transition-none',
              on && 'translate-x-[18px]',
            )}
          />
        </button>
      </div>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}
