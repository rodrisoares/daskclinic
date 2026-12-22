import { useController } from 'react-hook-form';
import type { FieldPath, FieldValues } from 'react-hook-form';
import { cn } from '@/lib/utils';
import { CONTROL } from './control-styles';
import { Field } from './field';
import type { BaseFieldProps } from './field';

/** `app`: os 6 números do aplicativo. `recovery`: um dos 10 guardados. */
export type CodeKind = 'app' | 'recovery';

const KINDS = {
  app: {
    clean: (text: string) => text.replace(/\D/g, '').slice(0, 6),
    className:
      'h-15 font-heading text-[28px] font-semibold tracking-[12px] md:h-15 md:text-[28px]',
    input: { inputMode: 'numeric', autoComplete: 'one-time-code' },
  },
  recovery: {
    clean: (text: string) => {
      const code = text
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 8);
      return code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
    },
    className:
      'h-14 font-mono text-[22px] font-semibold tracking-[4px] md:h-14 md:text-[22px]',
    input: {
      autoComplete: 'off',
      autoCapitalize: 'characters',
      placeholder: 'XXXX-XXXX',
    },
  },
} as const;

/** O campo grande do código da verificação em duas etapas. */
export function CodeField<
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
  kind,
}: BaseFieldProps<Values, Name, Output> & { kind: CodeKind }) {
  const { field, fieldState } = useController({ control, name, disabled });
  const { clean, className: look, input } = KINDS[kind];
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
          type="text"
          spellCheck={false}
          onChange={(event) => field.onChange(clean(event.target.value))}
          className={cn(CONTROL, 'text-center', look)}
        />
      )}
    </Field>
  );
}
