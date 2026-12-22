import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { BellList } from '@/components/notifications/bell-list';
import { usePanelOpen } from '@/hooks/use-panel-open';
import type { ProfileMenu } from '@/lib/navigation/menu';
import { PLATFORM_TIME_ZONE } from '@/lib/notifications/notification-times';
import { useBell } from '@/lib/notifications/use-bell';
import { useNotificationActions } from '@/lib/notifications/use-notification-actions';
import { useSession } from '@/lib/session/session';
import { cn } from '@/lib/utils';
import { FloatingPanel } from './floating-panel';

interface NotificationsProps {
  menu: ProfileMenu;
}

const TEXT_BUTTON =
  'font-medium text-link disabled:cursor-not-allowed disabled:opacity-(--button-disabled-opacity)';

/** O que os dois sinos mostram: o número, e a lista com "Marcar como lidos". */
function useBellPanel(listClassName?: string) {
  const { clinic } = useSession();
  const { data } = useBell();
  const actions = useNotificationActions();
  const unread = data?.unread ?? 0;
  return {
    unread,
    readAll: (className: string) => (
      <button
        type="button"
        disabled={unread === 0}
        onClick={() => void actions.readAll()}
        className={cn(TEXT_BUTTON, className)}
      >
        Marcar como lidos
      </button>
    ),
    list: (
      <BellList
        timeZone={clinic?.timezone ?? PLATFORM_TIME_ZONE}
        actions={actions}
        className={listClassName}
      />
    ),
  };
}

function bellLabel(unread: number): string {
  if (unread === 0) return 'Avisos, nenhum novo';
  return unread === 1 ? 'Avisos, 1 não lido' : `Avisos, ${unread} não lidos`;
}

function UnreadBadge({
  count,
  className,
}: {
  count: number;
  className: string;
}) {
  if (count === 0) return null;
  return (
    <span
      aria-hidden="true"
      className={`absolute flex items-center justify-center rounded-full bg-error px-1 font-bold text-error-foreground ${className}`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

function PanelLinks({ menu }: { menu: ProfileMenu }) {
  const link = 'text-[13px] font-medium text-link no-underline hover:underline';
  return (
    <div className="flex flex-wrap justify-between gap-2 border-t border-surface-border px-4 py-3">
      <Link to={menu.notifications} className={link}>
        Ver todos os avisos
      </Link>
      <Link to={menu.notificationSettings} className={link}>
        Preferências de avisos
      </Link>
    </div>
  );
}

/** O sino da barra do topo, com a lista embaixo dele. */
export function NotificationsPopover({ menu }: NotificationsProps) {
  const [open, setOpen] = usePanelOpen();
  const { unread, readAll, list } = useBellPanel('max-h-[430px]');
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={bellLabel(unread)}
        className="relative flex size-10 flex-none items-center justify-center rounded-full border border-control-border bg-control text-foreground data-popup-open:bg-surface-active"
      >
        <Icon name="bell" size={20} />
        <UnreadBadge
          count={unread}
          className="-top-[3px] -right-[3px] h-[18px] min-w-[18px] text-[11px]"
        />
      </Popover.Trigger>
      {/* A lista termina a 20 px da borda da janela, e não embaixo do sino. */}
      <FloatingPanel
        label="Avisos"
        side="bottom"
        align="end"
        sideOffset={6}
        alignOffset={-52}
        className="w-[400px] p-0"
      >
        <div className="flex items-center justify-between border-b border-surface-border px-4 py-3.5">
          <h2 className="font-heading text-base font-semibold">Avisos</h2>
          <span className="flex gap-3.5">
            {readAll('min-h-8 text-[13px]')}
            <Popover.Close className={cn(TEXT_BUTTON, 'min-h-8 text-[13px]')}>
              Fechar
            </Popover.Close>
          </span>
        </div>
        {list}
        <PanelLinks menu={menu} />
      </FloatingPanel>
    </Popover.Root>
  );
}

/** O sino do celular: a lista desce do topo da tela. */
export function NotificationsSheet({ menu }: NotificationsProps) {
  const [open, setOpen] = usePanelOpen();
  const { unread, readAll, list } = useBellPanel('min-h-0 flex-1');
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label={bellLabel(unread)}
        className="relative ml-1 flex size-10 flex-none items-center justify-center rounded-lg"
      >
        <Icon name="bell" size={22} />
        <UnreadBadge
          count={unread}
          className="top-0.5 right-0.5 h-4 min-w-4 text-[10px]"
        />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-overlay" />
        <Dialog.Popup className="fixed inset-x-0 top-0 z-50 flex max-h-[min(620px,calc(100svh-56px))] flex-col overflow-hidden rounded-b-3xl bg-surface-overlay text-foreground outline-none">
          <div className="flex items-center justify-between border-b border-surface-border px-4 py-3.5">
            <Dialog.Title className="font-heading text-[17px] font-semibold">
              Avisos
            </Dialog.Title>
            <span className="flex gap-3.5">
              {readAll('min-h-10 text-sm')}
              <Dialog.Close className={cn(TEXT_BUTTON, 'min-h-10 text-sm')}>
                Fechar
              </Dialog.Close>
            </span>
          </div>
          {list}
          <PanelLinks menu={menu} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
