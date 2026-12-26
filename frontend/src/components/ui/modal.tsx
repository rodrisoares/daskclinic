import { Dialog } from '@base-ui/react/dialog';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { CloseButton, SheetHandle, SurfaceFooter } from './surface-parts';
import { BACKDROP, surfaceStyles, viewportStyles } from './surface-styles';
import type { Placement } from './surface-styles';
import { UnsavedGuard } from './unsaved-guard';

interface ModalProps {
  open: boolean;
  /** Chamado só quando a janela pode mesmo fechar. */
  onClose: () => void;
  title: string;
  /** Uma linha curta em cima do título, como "Passo 1 de 2". */
  eyebrow?: string;
  /** Uma linha menor embaixo do título. */
  subtitle?: ReactNode;
  /** Ao lado do título, como a escolha entre dois modos. */
  titleAside?: ReactNode;
  /** `side` é o painel que entra pela direita. No celular, os dois viram folha. */
  placement?: Placement;
  /** A largura no computador, em pixels. */
  width?: number;
  /** Algo foi preenchido e não foi salvo: fechar pergunta antes. */
  dirty?: boolean;
  /** Está salvando: não fecha até terminar. */
  busy?: boolean;
  /** O nome do X, quando "Fechar" não diz o que acontece. */
  closeLabel?: string;
  /** Os botões do fim. */
  footer?: ReactNode;
  children: ReactNode;
}

/**
 * A janela das telas. Fecha com o X e com Esc; o painel e a folha fecham também
 * com o toque fora. Trocar de tela a fecha, e, com algo preenchido, até o Voltar
 * do navegador pergunta antes.
 */
export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  subtitle,
  titleAside,
  placement = 'center',
  width = placement === 'side' ? 520 : 560,
  dirty = false,
  busy = false,
  closeLabel = 'Fechar',
  footer,
  children,
}: ModalProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const [asking, setAsking] = useState(false);
  // O formulário voltou ao começo: não há mais o que perguntar.
  if (asking && !dirty) setAsking(false);
  const popupRef = useRef<HTMLDivElement>(null);
  const { key } = useLocation();
  const openedAt = useRef(key);

  useEffect(() => {
    if (!open) openedAt.current = key;
    else if (openedAt.current !== key) {
      openedAt.current = key;
      onClose();
    }
  }, [open, key, onClose]);

  const requestClose = () => {
    if (busy) return;
    if (dirty) setAsking(true);
    else onClose();
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => !next && requestClose()}
      disablePointerDismissal={placement === 'center' && isDesktop}
    >
      <Dialog.Portal>
        <Dialog.Backdrop forceRender className={BACKDROP} />
        <Dialog.Viewport className={viewportStyles(placement)}>
          <Dialog.Popup
            ref={popupRef}
            // No celular, o foco no campo subiria o teclado por cima da folha.
            initialFocus={
              !isDesktop
                ? popupRef
                : titleAside
                  ? // O primeiro campo, e não o que fica ao lado do título.
                    () => popupRef.current?.querySelector('input') ?? true
                  : undefined
            }
            style={isDesktop ? { maxWidth: width } : undefined}
            className={surfaceStyles(placement)}
          >
            <SheetHandle />
            <div
              className={cn(
                'flex flex-none items-start gap-3 px-4 pt-3 pb-3',
                placement === 'side'
                  ? 'md:border-b md:border-surface-border md:px-5 md:pt-4'
                  : 'md:px-6 md:pt-[22px] md:pb-3.5',
              )}
            >
              <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                {eyebrow && (
                  <p className="text-xs font-semibold tracking-[.04em] text-link uppercase">
                    {eyebrow}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <Dialog.Title className="font-heading text-lg leading-[1.3] font-semibold wrap-anywhere md:text-[19px]">
                    {title}
                  </Dialog.Title>
                  {titleAside}
                </div>
                {subtitle && (
                  <Dialog.Description className="text-[13px] text-muted-foreground">
                    {subtitle}
                  </Dialog.Description>
                )}
              </div>
              <Dialog.Close
                aria-label={closeLabel}
                aria-disabled={busy || undefined}
                render={<CloseButton placement={placement} />}
              />
            </div>
            <div
              className={cn(
                'flex min-h-0 flex-1 flex-col gap-3.5 px-4 py-1 max-md:overflow-y-auto max-md:overscroll-contain',
                !footer && 'pb-5',
                placement === 'side'
                  ? 'md:overflow-y-auto md:px-5 md:py-4'
                  : 'md:px-6 md:py-0',
                placement === 'center' && !footer && 'md:pb-[22px]',
              )}
            >
              {children}
            </div>
            {footer && (
              <SurfaceFooter side={placement === 'side'}>
                {footer}
              </SurfaceFooter>
            )}
            {open && (dirty || busy) && (
              <UnsavedGuard
                asking={asking}
                busy={busy}
                onDiscard={() => {
                  setAsking(false);
                  onClose();
                }}
                onKeepEditing={() => setAsking(false)}
              />
            )}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * O "Cancelar" do fim da janela. Fecha pelo mesmo caminho do X: com algo
 * preenchido, pergunta antes.
 */
export function ModalCancel({
  busy = false,
  children = 'Cancelar',
}: {
  /** O mesmo da janela: salvando, ela não fecha. */
  busy?: boolean;
  children?: ReactNode;
}) {
  return (
    <Dialog.Close
      aria-disabled={busy || undefined}
      render={<Button variant="secondary" />}
    >
      {children}
    </Dialog.Close>
  );
}
