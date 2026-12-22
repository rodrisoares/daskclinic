import { Popover } from '@base-ui/react/popover';
import { Link } from 'react-router';
import { ClinicBadge } from '@/components/clinic-badge';
import { Icon } from '@/components/icon';
import { UnreadCount } from '@/components/notifications/unread-count';
import { usePanelOpen } from '@/hooks/use-panel-open';
import { ENTRY } from '@/lib/navigation/entry-paths';
import { useBell } from '@/lib/notifications/use-bell';
import type { Clinic } from '@/lib/session/session';
import { cn } from '@/lib/utils';
import { FloatingPanel } from './floating-panel';

interface ClinicSwitcherProps {
  clinics: Clinic[];
  clinic: Clinic;
  onSelect: (clinicId: string) => void;
}

/** A clínica atual. Só quem tem mais de uma ganha o botão para trocar. */
export function ClinicSwitcher({
  clinics,
  clinic,
  onSelect,
}: ClinicSwitcherProps) {
  const [open, setOpen] = usePanelOpen();
  const unread = useBell().data?.unreadByClinic ?? {};
  const othersUnread = clinics.some(
    ({ id }) => id !== clinic.id && unread[id] > 0,
  );
  const box =
    'flex h-[38px] max-w-[240px] items-center gap-2 rounded-md border border-control-border bg-control px-3 text-sm font-medium text-foreground';

  if (clinics.length < 2) {
    return (
      <span className={box}>
        <span className="truncate">{clinic.name}</span>
      </span>
    );
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={`${clinic.name}, trocar de clínica${othersUnread ? '. Outras clínicas têm avisos não lidos' : ''}`}
        className={cn(
          box,
          'data-popup-open:border-brand data-popup-open:ring-3 data-popup-open:ring-surface-active',
        )}
      >
        <span className="truncate">{clinic.name}</span>
        {othersUnread && (
          <span className="size-2 flex-none rounded-full bg-brand" />
        )}
        <Icon
          name="chevronDown"
          size={16}
          className={cn(open && 'rotate-180')}
        />
      </Popover.Trigger>
      <FloatingPanel
        label="Trocar de clínica"
        side="bottom"
        align="start"
        sideOffset={8}
        className="w-[360px]"
      >
        <p className="mx-2.5 my-2 text-xs leading-[1.45] text-muted-foreground">
          Troque sem sair. Cada clínica tem a própria equipe, os próprios avisos
          e a própria assinatura.
        </p>
        <ul className="flex flex-col gap-0.5">
          {clinics.map((item) => {
            const selected = item.id === clinic.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={selected ? 'true' : undefined}
                  onClick={() => {
                    setOpen(false);
                    onSelect(item.id);
                  }}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-md p-2.5 text-left -outline-offset-2',
                    selected ? 'bg-surface-active' : 'hover:bg-nav-hover',
                  )}
                >
                  <ClinicBadge clinic={item} />
                  <span className="flex min-w-0 flex-1 flex-col gap-px">
                    <span
                      className={cn(
                        'font-medium',
                        selected && 'text-nav-active-text',
                      )}
                    >
                      {item.name}
                    </span>
                    <span className="text-xs text-nav-text">{item.role}</span>
                  </span>
                  <UnreadCount count={unread[item.id] ?? 0} />
                  {selected && (
                    <Icon
                      name="check"
                      size={16}
                      strokeWidth={2}
                      className="text-nav-active-text"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        <Link
          to={ENTRY.chooseClinic}
          className="mt-1 block border-t border-overlay-divider p-2.5 text-[13px] font-medium text-link underline -outline-offset-2 hover:no-underline"
        >
          Ver todas as clínicas
        </Link>
      </FloatingPanel>
    </Popover.Root>
  );
}
