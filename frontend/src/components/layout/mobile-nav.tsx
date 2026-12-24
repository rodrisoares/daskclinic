import { Dialog } from '@base-ui/react/dialog';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { usePanelOpen } from '@/hooks/use-panel-open';
import type {
  MenuEntry,
  MenuGroup,
  MenuLink,
  ProfileMenu,
} from '@/lib/navigation/menu';
import { isEntryCurrent, isGroup, splitForMobile } from '@/lib/navigation/menu';
import { cn } from '@/lib/utils';

const ROW =
  'flex min-h-11 w-full items-center gap-3.5 rounded-lg px-3 text-left text-[15px] no-underline -outline-offset-2';

function rowColor(active: boolean): string {
  return active
    ? 'bg-surface-active font-medium text-nav-active-text'
    : 'text-foreground hover:bg-nav-hover';
}

interface SheetListProps {
  current: MenuLink | undefined;
}

function SheetAreas({
  group,
  current,
  className,
}: SheetListProps & { group: MenuGroup; className?: string }) {
  return (
    <>
      {group.children.map((child) => {
        const active = child.to === current?.to;
        return (
          <li key={child.to}>
            <Link
              to={child.to}
              aria-current={active ? 'page' : undefined}
              className={cn(ROW, rowColor(active), className)}
            >
              {child.label}
            </Link>
          </li>
        );
      })}
    </>
  );
}

/** Um grupo dentro de "Mais": abre as áreas ali mesmo, como no computador. */
function SheetGroup({ group, current }: SheetListProps & { group: MenuGroup }) {
  const listId = useId();
  const hasCurrent = isEntryCurrent(group, current);
  const [open, setOpen] = useState(hasCurrent);
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
        className={cn(ROW, rowColor(hasCurrent && !open))}
      >
        <Icon name={group.icon} size={20} />
        <span className="min-w-0 flex-1">{group.label}</span>
        <Icon
          name="chevronDown"
          size={16}
          className={cn('transition-transform', open && 'rotate-180')}
        />
      </button>
      <ul id={listId} hidden={!open} aria-label={`Áreas de ${group.label}`}>
        <SheetAreas
          group={group}
          current={current}
          className="pl-[46px] text-sm"
        />
      </ul>
    </li>
  );
}

interface BarSheetProps {
  label: string;
  icon: IconName;
  title: string;
  active: boolean;
  children: ReactNode;
}

function barItem(active: boolean): string {
  return cn(
    'flex min-w-0 flex-col items-center justify-center gap-[3px] text-[11px] font-medium no-underline -outline-offset-2',
    active ? 'text-nav-active-text' : 'text-nav-bar-text',
  );
}

/** Um botão da barra que sobe uma folha, sem cobrir a barra. */
function BarSheet({ label, icon, title, active, children }: BarSheetProps) {
  const [open, setOpen] = usePanelOpen();
  return (
    <Dialog.Root open={open} onOpenChange={setOpen} modal="trap-focus">
      <Dialog.Trigger className={barItem(active || open)}>
        <Icon name={icon} size={22} />
        <span className="max-w-full truncate">{label}</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-x-0 top-[calc(3.5rem+var(--shell-top))] bottom-16 z-40 bg-overlay" />
        <Dialog.Popup className="fixed inset-x-0 bottom-16 z-40 flex max-h-[calc(100svh-136px-var(--shell-top))] flex-col overflow-y-auto overscroll-contain rounded-t-3xl bg-surface-overlay px-2 pt-2.5 pb-2 text-foreground outline-none">
          <span
            aria-hidden="true"
            className="mb-1.5 h-1 w-10 flex-none self-center rounded-xs bg-sheet-handle"
          />
          <Dialog.Title className="px-3 pt-1 pb-1.5 text-xs text-muted-foreground">
            {title}
          </Dialog.Title>
          <ul>{children}</ul>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function BarEntry({
  entry,
  current,
}: {
  entry: MenuEntry;
  current: MenuLink | undefined;
}) {
  const active = isEntryCurrent(entry, current);
  if (isGroup(entry)) {
    return (
      <BarSheet
        label={entry.label}
        title={entry.label}
        icon={entry.icon}
        active={active}
      >
        <SheetAreas group={entry} current={current} />
      </BarSheet>
    );
  }
  return (
    <Link
      to={entry.to}
      aria-current={active ? 'page' : undefined}
      className={barItem(active)}
    >
      <Icon name={entry.icon} size={22} />
      <span className="max-w-full truncate">
        {entry.shortLabel ?? entry.label}
      </span>
    </Link>
  );
}

interface MobileNavProps {
  menu: ProfileMenu;
  current: MenuLink | undefined;
}

/** A barra de baixo do celular: até 5 itens, com o resto em "Mais". */
export function MobileNav({ menu, current }: MobileNavProps) {
  const { bar, more } = splitForMobile(menu);
  return (
    <nav
      aria-label="Menu principal"
      className="fixed inset-x-0 bottom-0 z-30 grid h-16 auto-cols-fr grid-flow-col border-t border-surface-border bg-surface-nav"
    >
      {bar.map((entry) => (
        <BarEntry key={entry.label} entry={entry} current={current} />
      ))}
      {more.length > 0 && (
        <BarSheet
          label="Mais"
          title="Mais"
          icon="more"
          active={more.some((entry) => isEntryCurrent(entry, current))}
        >
          {more.map((entry) =>
            isGroup(entry) ? (
              <SheetGroup key={entry.label} group={entry} current={current} />
            ) : (
              <li key={entry.label}>
                <Link
                  to={entry.to}
                  aria-current={
                    isEntryCurrent(entry, current) ? 'page' : undefined
                  }
                  className={cn(ROW, rowColor(isEntryCurrent(entry, current)))}
                >
                  <Icon name={entry.icon} size={20} />
                  {entry.label}
                </Link>
              </li>
            ),
          )}
        </BarSheet>
      )}
    </nav>
  );
}
