import { AlertDialog } from '@base-ui/react/alert-dialog';
import { useRef } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { SheetHandle, SurfaceFooter } from './surface-parts';
import { BACKDROP, surfaceStyles, viewportStyles } from './surface-styles';

export interface ConfirmOptions {
  /** A pergunta, como "Desativar Carla Souza?". */
  title: string;
  /** O que acontece se a pessoa confirmar. */
  description?: ReactNode;
  /** O verbo da ação, como "Desativar agora". */
  confirmLabel: string;
  cancelLabel?: string;
  /** A ação apaga ou desfaz algo: o botão fica vermelho. */
  danger?: boolean;
}

interface ConfirmDialogProps extends ConfirmOptions {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * A pergunta antes de uma ação. Não fecha com o clique fora, e o foco começa em
 * "Cancelar", para o Enter de quem estava digitando não confirmar nada.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancelar',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !next && onCancel()}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop forceRender className={BACKDROP} />
        <AlertDialog.Viewport className={viewportStyles('center')}>
          <AlertDialog.Popup
            initialFocus={cancelRef}
            className={cn(surfaceStyles('center'), 'md:max-w-[560px]')}
          >
            <SheetHandle />
            <div className="flex min-h-0 flex-col gap-3.5 overflow-y-auto px-4 pt-4 md:px-6 md:pt-[22px]">
              <AlertDialog.Title className="font-heading text-lg leading-[1.3] font-semibold md:text-[19px]">
                {title}
              </AlertDialog.Title>
              {description && (
                <AlertDialog.Description
                  render={<div />}
                  className="text-sm leading-normal text-label"
                >
                  {description}
                </AlertDialog.Description>
              )}
            </div>
            <SurfaceFooter>
              <Button ref={cancelRef} variant="secondary" onClick={onCancel}>
                {cancelLabel}
              </Button>
              <Button
                variant={danger ? 'danger' : 'primary'}
                onClick={onConfirm}
              >
                {confirmLabel}
              </Button>
            </SurfaceFooter>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
