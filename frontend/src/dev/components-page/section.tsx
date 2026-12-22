import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Um grupo de exemplos, com um rótulo pequeno em cima. */
export function Example({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <h3 className="text-[13px] font-medium text-subtle">{title}</h3>
      <div className={cn('flex flex-wrap items-center gap-2.5', className)}>
        {children}
      </div>
    </div>
  );
}

/** O cartão branco das telas, para ver a peça sobre o fundo de verdade. */
export function Card({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-5 rounded-2xl border border-surface-border bg-surface p-4 md:p-5',
        className,
      )}
    >
      {children}
    </div>
  );
}
