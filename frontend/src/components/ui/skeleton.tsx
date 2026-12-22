import { cn } from '@/lib/utils';

/** Um bloco cinza no lugar do que ainda não chegou. O tamanho vem na classe. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'block h-3.5 animate-pulse rounded-sm bg-skeleton motion-reduce:animate-none',
        className,
      )}
    />
  );
}

/** Diz ao leitor de tela o que os blocos cinza mostram a quem enxerga. */
export function LoadingLabel({ label = 'Carregando...' }: { label?: string }) {
  return (
    <span role="status" className="sr-only">
      {label}
    </span>
  );
}

/** Um formulário que ainda não chegou: rótulo e campo, repetidos. */
export function FormSkeleton({ fields = 4 }: { fields?: number }) {
  return (
    <div className="flex flex-col gap-4">
      <LoadingLabel />
      {Array.from({ length: fields }, (_, index) => (
        <div key={index} className="flex flex-col gap-2">
          <Skeleton className="w-28" />
          <Skeleton className="h-12 rounded-lg md:h-10" />
        </div>
      ))}
    </div>
  );
}

/** Um cartão de texto que ainda não chegou. */
export function TextSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="flex flex-col gap-2.5">
      <LoadingLabel />
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton
          key={index}
          className={index === lines - 1 ? 'w-3/5' : undefined}
        />
      ))}
    </div>
  );
}
