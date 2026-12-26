import { useId } from 'react';
import type { ReactNode } from 'react';
import type {
  FieldPath,
  FieldValues,
  UseControllerProps,
} from 'react-hook-form';
import { Icon } from '@/components/icon';
import { cn } from '@/lib/utils';

/** O que todo campo recebe. O `control` vem do `useZodForm()`. */
export interface BaseFieldProps<
  Values extends FieldValues,
  Name extends FieldPath<Values>,
  Output,
> extends Pick<
  UseControllerProps<Values, Name, Output>,
  'control' | 'name' | 'disabled'
> {
  label: string;
  /** Mostra "(opcional)" ao lado do rótulo. */
  optional?: boolean;
  /** Uma explicação curta embaixo do campo. */
  hint?: ReactNode;
  className?: string;
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <span
      id={id}
      role="alert"
      className="flex items-start gap-1.5 text-[13px] leading-[1.45] text-error-text"
    >
      <Icon name="alert" size={16} strokeWidth={2} className="mt-px" />
      <span className="min-w-0 wrap-anywhere">{message}</span>
    </span>
  );
}

export function FieldHint({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return (
    <span id={id} className="text-xs leading-[1.45] text-muted-foreground">
      {children}
    </span>
  );
}

export function OptionalMark() {
  return <span className="font-normal text-muted-foreground"> (opcional)</span>;
}

interface ControlAttributes {
  id: string;
  'aria-invalid': true | undefined;
  'aria-describedby': string | undefined;
}

interface FieldProps {
  label: string;
  optional?: boolean;
  hint?: ReactNode;
  error?: string;
  className?: string;
  /** Algo maior que uma linha de ajuda, embaixo do campo, como uma lista. */
  details?: ReactNode;
  /** Ao lado do rótulo, fora do nome do campo: uma etiqueta, a idade. */
  aside?: ReactNode;
  /** Recebe os atributos que ligam o campo ao rótulo, à ajuda e ao erro. */
  children: (attributes: ControlAttributes) => ReactNode;
}

/** O rótulo em cima, o campo, a ajuda e o erro embaixo. */
export function Field({
  label,
  optional,
  hint,
  error,
  className,
  details,
  aside,
  children,
}: FieldProps) {
  const id = useId();
  const describedBy = [
    hint && `${id}-hint`,
    details && `${id}-details`,
    error && `${id}-error`,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className="flex flex-wrap items-center gap-x-1.5 text-sm">
        <label htmlFor={id} className="font-medium text-label">
          {label}
          {optional && <OptionalMark />}
        </label>
        {aside}
      </span>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy || undefined,
      })}
      {hint && <FieldHint id={`${id}-hint`}>{hint}</FieldHint>}
      {details && <div id={`${id}-details`}>{details}</div>}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}
