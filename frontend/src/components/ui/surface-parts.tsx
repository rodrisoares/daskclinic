import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** A alça da folha do celular. É só um desenho: a folha fecha pelo X. */
export function SheetHandle() {
  return (
    <span
      aria-hidden="true"
      className="mt-2.5 h-1 w-10 flex-none self-center rounded-xs bg-sheet-handle md:hidden"
    />
  );
}

interface SurfaceFooterProps {
  side?: boolean;
  children: ReactNode;
}

/** Os botões do fim. No celular, dividem a largura e ficam mais altos. */
export function SurfaceFooter({ side, children }: SurfaceFooterProps) {
  return (
    <div
      className={cn(
        'flex flex-none flex-wrap justify-end gap-2.5 px-4 pt-3 pb-5 max-md:[&>button]:h-12 max-md:[&>button]:flex-1 max-md:[&>button]:rounded-xl max-md:[&>button]:text-[15px]',
        side
          ? 'md:border-t md:border-surface-border md:px-5 md:py-3.5'
          : 'md:px-6 md:pt-[18px] md:pb-[22px]',
      )}
    >
      {children}
    </div>
  );
}
