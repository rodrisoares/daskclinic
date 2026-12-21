import { Popover } from '@base-ui/react/popover';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface FloatingPanelProps extends Pick<
  ComponentProps<typeof Popover.Positioner>,
  'side' | 'align' | 'sideOffset' | 'alignOffset'
> {
  /** O nome do painel para o leitor de tela. */
  label: string;
  className?: string;
  children: ReactNode;
}

/**
 * O painel que abre ao lado do menu ou embaixo da barra do topo. Fecha com Esc
 * ou um clique fora, e o foco volta ao botão. Numa janela baixa, rola por dentro.
 */
export function FloatingPanel({
  label,
  className,
  children,
  ...position
}: FloatingPanelProps) {
  return (
    <Popover.Portal>
      <Popover.Positioner
        collisionPadding={8}
        className="z-50 outline-none"
        {...position}
      >
        <Popover.Popup
          aria-label={label}
          className={cn(
            'max-h-(--available-height) max-w-(--available-width) overflow-y-auto rounded-xl border border-overlay-border bg-surface-overlay p-1.5 text-sm leading-[1.35] text-foreground shadow-overlay outline-none',
            className,
          )}
        >
          {children}
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  );
}
