import { cn } from '@/lib/utils';

/** O giro pequeno do botão que está trabalhando. O texto ao lado diz o quê. */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'size-4 flex-none animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-[spin_3s_linear_infinite]',
        className,
      )}
    />
  );
}
