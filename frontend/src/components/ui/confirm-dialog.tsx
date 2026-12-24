import { AlertDialog } from '@base-ui/react/alert-dialog';
import { useRef } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { CloseButton, SheetHandle, SurfaceFooter } from './surface-parts';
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
  /** Um desenho num círculo, ao lado do título. */
  icon?: IconName;
  /** A pessoa precisa escolher: sem X e sem Esc. */
  mustChoose?: boolean;
  /** O botão que está trabalhando. O outro espera. */
  busy?: 'confirm' | 'cancel' | null;
}

/**
 * A pergunta antes de uma ação. Não fecha com o clique fora, o X vale como
 * "Cancelar", e o foco começa nele, para o Enter de quem estava digitando não confirmar nada.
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
  icon,
  mustChoose = false,
  busy = null,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && !mustChoose && !busy) onCancel();
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Backdrop forceRender className={BACKDROP} />
        <AlertDialog.Viewport className={viewportStyles('center')}>
          <AlertDialog.Popup
            initialFocus={cancelRef}
            className={cn(surfaceStyles('center'), 'md:max-w-[560px]')}
          >
            <SheetHandle />
            <div className="flex min-h-0 flex-col gap-3.5 overflow-y-auto px-4 pt-4 md:px-6 md:pt-[22px]">
              <div
                className={cn(
                  'flex gap-3',
                  icon ? 'items-center' : 'items-start',
                )}
              >
                {icon && (
                  <span className="flex size-10 flex-none items-center justify-center rounded-full bg-tag-neutral-bg text-tag-neutral-text">
                    <Icon name={icon} size={20} strokeWidth={2} />
                  </span>
                )}
                <AlertDialog.Title className="min-w-0 flex-1 font-heading text-lg leading-[1.3] font-semibold wrap-anywhere md:text-[19px]">
                  {title}
                </AlertDialog.Title>
                {!mustChoose && (
                  <AlertDialog.Close
                    render={<CloseButton placement="center" />}
                  />
                )}
              </div>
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
              <Button
                ref={cancelRef}
                variant="secondary"
                loading={busy === 'cancel'}
                disabled={busy === 'confirm'}
                onClick={onCancel}
              >
                {cancelLabel}
              </Button>
              <Button
                variant={danger ? 'danger' : 'primary'}
                loading={busy === 'confirm'}
                disabled={busy === 'cancel'}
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
