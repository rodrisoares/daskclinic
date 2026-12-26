import type { ReactNode } from 'react';
import { CONTROL } from '@/components/form/control-styles';
import { Field } from '@/components/form/field';

/** Um campo de texto de um rascunho, sem o react-hook-form. */
export const DraftTextField = ({
  label,
  value,
  error,
  hint,
  optional,
  placeholder,
  className,
  onChange,
}: {
  label: string;
  value: string;
  error: string;
  hint?: ReactNode;
  optional?: boolean;
  placeholder?: string;
  className?: string;
  onChange: (value: string) => void;
}) => (
  <Field {...{ label, hint, optional, className }} error={error || undefined}>
    {(attributes) => (
      <input
        {...attributes}
        type="text"
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onChange={({ target }) => onChange(target.value)}
        className={CONTROL}
      />
    )}
  </Field>
);
