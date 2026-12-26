import { useId } from 'react';
import { CONTROL } from '@/components/form/control-styles';
import { Icon } from '@/components/icon';
import { cn } from '@/lib/utils';

const LABEL = 'text-[13px] font-medium text-label';

/** A busca de uma lista. Filtra enquanto a pessoa digita. */
export function SearchFilter({
  label,
  placeholder,
  value,
  onChange,
  labelClassName,
  className,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  /** Para o rótulo ficar igual aos dos filtros ao lado. */
  labelClassName?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className={cn(LABEL, labelClassName)}>
        {label}
      </label>
      <input
        id={id}
        type="search"
        value={value}
        maxLength={100}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={cn(CONTROL, 'text-ellipsis placeholder:text-placeholder')}
      />
    </div>
  );
}

/** Uma lista suspensa que filtra ou ordena na hora, fora de um formulário. */
export function SelectFilter<Value extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: readonly { value: Value; label: string; disabled?: boolean }[];
  value: Value;
  onChange: (value: Value) => void;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value as Value)}
          className={cn(
            CONTROL,
            'cursor-pointer appearance-none truncate pr-9 [&>option]:bg-surface-overlay',
          )}
        >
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
    </div>
  );
}
