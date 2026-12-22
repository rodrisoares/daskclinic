import type { ReactNode } from 'react';
import { useNotify } from '@/hooks/use-notify';
import { cn } from '@/lib/utils';

export const SOON_MESSAGE = 'Ainda não disponível nesta versão.';

/** Um link das telas cujo destino ainda não existe: o clique avisa. */
export function SoonLink({
  className,
  label,
  children,
}: {
  className?: string;
  /** O nome para o leitor de tela, quando o texto não basta. */
  label?: string;
  children: ReactNode;
}) {
  const notify = useNotify();
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => notify.info(SOON_MESSAGE)}
      className={cn('text-link underline hover:no-underline', className)}
    >
      {children}
    </button>
  );
}
