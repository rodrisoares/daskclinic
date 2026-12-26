import { useLayoutEffect, useRef, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { useController } from 'react-hook-form';
import type { FieldPath, FieldValues } from 'react-hook-form';
import { Icon } from '@/components/icon';
import { formatCents, parseMoney } from '@/lib/format/format';
import { applyMask, caretAfterMask, MASKS } from '@/lib/format/masks';
import type { MaskName } from '@/lib/format/masks';
import { cn } from '@/lib/utils';
import { CONTROL, TEXTAREA } from './control-styles';
import { Field } from './field';
import type { BaseFieldProps } from './field';

type InputProps = ComponentProps<'input'>;

interface TextFieldProps<
  Values extends FieldValues,
  Name extends FieldPath<Values>,
  Output,
>
  extends
    BaseFieldProps<Values, Name, Output>,
    Pick<
      InputProps,
      'placeholder' | 'autoComplete' | 'inputMode' | 'maxLength' | 'min' | 'max'
    > {
  /** `date` e `time` guardam "aaaa-mm-dd" e "hh:mm", com o seletor do aparelho. */
  type?: 'text' | 'email' | 'date' | 'time' | 'search' | 'url';
}

/** Campo de uma linha: texto, e-mail, data e hora. */
export function TextField<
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
  type = 'text',
  max,
  ...input
}: TextFieldProps<Values, Name, Output>) {
  const { field, fieldState } = useController({ control, name, disabled });
  return (
    <Field
      {...{ label, optional, hint, className }}
      error={fieldState.error?.message}
    >
      {(attributes) => (
        <input
          {...attributes}
          {...input}
          {...field}
          type={type}
          // Sem um limite, o Chrome aceita ano de 6 números.
          max={max ?? (type === 'date' ? '9999-12-31' : undefined)}
          className={CONTROL}
        />
      )}
    </Field>
  );
}

interface TextareaFieldProps<
  Values extends FieldValues,
  Name extends FieldPath<Values>,
  Output,
> extends BaseFieldProps<Values, Name, Output> {
  rows?: number;
  placeholder?: string;
}

export function TextareaField<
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
  rows = 3,
  placeholder,
}: TextareaFieldProps<Values, Name, Output>) {
  const { field, fieldState } = useController({ control, name, disabled });
  return (
    <Field
      {...{ label, optional, hint, className }}
      error={fieldState.error?.message}
    >
      {(attributes) => (
        <textarea
          {...attributes}
          {...field}
          rows={rows}
          placeholder={placeholder}
          className={TEXTAREA}
        />
      )}
    </Field>
  );
}

interface PasswordFieldProps<
  Values extends FieldValues,
  Name extends FieldPath<Values>,
  Output,
> extends BaseFieldProps<Values, Name, Output> {
  autoComplete: 'current-password' | 'new-password';
  /** As regras da senha nova, embaixo do campo. */
  details?: ReactNode;
}

export function PasswordField<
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
  autoComplete,
  details,
}: PasswordFieldProps<Values, Name, Output>) {
  const { field, fieldState } = useController({ control, name, disabled });
  const [visible, setVisible] = useState(false);
  return (
    <Field
      {...{ label, optional, hint, className, details }}
      error={fieldState.error?.message}
    >
      {(attributes) => (
        <div className="relative">
          <input
            {...attributes}
            {...field}
            type={visible ? 'text' : 'password'}
            autoComplete={autoComplete}
            autoCapitalize="none"
            spellCheck={false}
            className={cn(CONTROL, 'pr-[104px]')}
          />
          <button
            type="button"
            aria-label={visible ? 'Ocultar a senha' : 'Mostrar a senha'}
            disabled={field.disabled}
            onClick={() => setVisible(!visible)}
            className="absolute inset-y-[3px] right-[5px] flex items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-link disabled:cursor-not-allowed disabled:opacity-(--button-disabled-opacity)"
          >
            <Icon name={visible ? 'eyeOff' : 'eye'} strokeWidth={2} />
            {visible ? 'Ocultar' : 'Mostrar'}
          </button>
        </div>
      )}
    </Field>
  );
}

interface MaskedFieldProps<
  Values extends FieldValues,
  Name extends FieldPath<Values>,
  Output,
> extends BaseFieldProps<Values, Name, Output> {
  mask: MaskName;
  autoComplete?: string;
  /** Ao lado do rótulo, como a idade. */
  aside?: ReactNode;
  /** O campo que falta preencher, em destaque. */
  highlight?: boolean;
}

/** CPF, CNPJ, telefone, CEP e data digitada. O campo guarda o texto com a máscara. */
export function MaskedField<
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
  mask,
  autoComplete,
  aside,
  highlight = false,
}: MaskedFieldProps<Values, Name, Output>) {
  const {
    field: { ref: fieldRef, ...field },
    fieldState,
  } = useController({ control, name, disabled });
  const inputRef = useRef<HTMLInputElement | null>(null);
  const caret = useRef<number | null>(null);
  // Muda a cada tecla, para o cursor voltar ao lugar mesmo se o texto ficar igual.
  const [, setEdits] = useState(0);

  useLayoutEffect(() => {
    if (caret.current === null) return;
    inputRef.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  return (
    <Field
      {...{ label, optional, hint, className, aside }}
      error={fieldState.error?.message}
    >
      {(attributes) => (
        <input
          {...attributes}
          {...field}
          ref={(element) => {
            inputRef.current = element;
            fieldRef(element);
          }}
          type="text"
          inputMode={MASKS[mask].inputMode}
          placeholder={MASKS[mask].placeholder}
          autoComplete={autoComplete ?? 'off'}
          value={applyMask(mask, field.value ?? '')}
          onChange={({ target }) => {
            const next = applyMask(mask, target.value);
            caret.current = caretAfterMask(
              mask,
              next,
              target.value.slice(0, target.selectionStart ?? undefined),
            );
            setEdits((edits) => edits + 1);
            field.onChange(next);
          }}
          className={cn(CONTROL, highlight && 'border-warning bg-warning-soft')}
        />
      )}
    </Field>
  );
}

/** O que dá para digitar num valor: números, pontos e uma vírgula com até 2 casas. */
function cleanMoneyText(text: string): string {
  const [whole, ...rest] = text.replace(/[^\d.,]/g, '').split(',');
  return rest.length === 0 ? whole : `${whole},${rest.join('').slice(0, 2)}`;
}

/** Dinheiro. O campo guarda os centavos, ou `null` quando está vazio. */
export function MoneyField<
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
  const { field, fieldState } = useController({ control, name, disabled });
  const value: number | null = field.value ?? null;
  const [typed, setTyped] = useState('');
  const formatted = value === null ? '' : formatCents(value);
  // Enquanto a pessoa digita, vale o texto dela. Se o valor mudou por fora, o dele.
  const text = parseMoney(typed) === value ? typed : formatted;

  return (
    <Field
      {...{ label, optional, hint, className }}
      error={fieldState.error?.message}
    >
      {(attributes) => (
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-subtle"
          >
            R$
          </span>
          <input
            {...attributes}
            {...field}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={text}
            onChange={({ target }) => {
              const next = cleanMoneyText(target.value);
              setTyped(next);
              field.onChange(parseMoney(next));
            }}
            onBlur={() => {
              setTyped(formatted);
              field.onBlur();
            }}
            className={cn(CONTROL, 'pl-[38px] tabular-nums')}
          />
        </div>
      )}
    </Field>
  );
}
