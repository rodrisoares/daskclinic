import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { buttonStyles } from './button-styles';
import type { ButtonStyle } from './button-styles';
import { Spinner } from './spinner';

interface ButtonProps extends ComponentProps<'button'>, ButtonStyle {
  /** Mostra o giro e ignora os cliques, sem tirar o foco do botão. */
  loading?: boolean;
  /** O texto enquanto trabalha, como "Salvando...". */
  loadingText?: string;
}

export function Button({
  variant,
  size,
  loading = false,
  loadingText,
  type = 'button',
  className,
  onClick,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      aria-disabled={loading || undefined}
      onClick={(event) => {
        if (loading) event.preventDefault();
        else onClick?.(event);
      }}
      className={cn(buttonStyles({ variant, size }), className)}
      {...props}
    >
      {loading && <Spinner />}
      {loading && loadingText ? loadingText : children}
    </button>
  );
}
