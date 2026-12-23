import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** A chave de liga e desliga, sem o texto. No formulário, usar o `SwitchField`. */
export function Switch({
  on,
  className,
  ...props
}: Omit<ComponentProps<'button'>, 'role' | 'type'> & { on: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={cn(
        'relative h-6 w-[42px] flex-none rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-(--button-disabled-opacity) motion-reduce:transition-none',
        on ? 'bg-brand' : 'bg-switch-off',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          'absolute top-0.5 left-0.5 size-5 rounded-full bg-switch-thumb shadow-switch transition-transform motion-reduce:transition-none',
          on && 'translate-x-[18px]',
        )}
      />
    </button>
  );
}
