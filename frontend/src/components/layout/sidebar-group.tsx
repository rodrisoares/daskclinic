import { Popover } from '@base-ui/react/popover';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { usePanelOpen } from '@/hooks/use-panel-open';
import type { MenuGroup, MenuLink } from '@/lib/navigation/menu';
import { isEntryCurrent } from '@/lib/navigation/menu';
import { cn } from '@/lib/utils';
import { FloatingPanel } from './floating-panel';
import { navIcon, navRow, navSubLink } from './nav-styles';
import { NavTooltip } from './nav-tooltip';

interface SidebarGroupProps {
  group: MenuGroup;
  current: MenuLink | undefined;
}

/**
 * O grupo no menu aberto: abre as áreas ali mesmo. Começa aberto quando a tela
 * atual é uma delas, até a pessoa abrir ou fechar.
 */
export function SidebarGroup({ group, current }: SidebarGroupProps) {
  const listId = useId();
  const [choice, setChoice] = useState<boolean | null>(null);
  const hasCurrent = isEntryCurrent(group, current);
  const open = choice ?? hasCurrent;

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setChoice(!open)}
        className={cn(
          navRow(hasCurrent && !open),
          hasCurrent && 'font-medium text-nav-active-text',
        )}
      >
        <Icon name={group.icon} />
        <span className="min-w-0 flex-1">{group.label}</span>
        <Icon
          name="chevronDown"
          size={16}
          className={cn('transition-transform', open && 'rotate-180')}
        />
      </button>
      <ul
        id={listId}
        hidden={!open}
        aria-label={`Áreas de ${group.label}`}
        className={cn('mb-1.5 flex-col gap-px', open && 'flex')}
      >
        {group.children.map((child) => {
          const active = child.to === current?.to;
          return (
            <li key={child.to} className="flex flex-col">
              <Link
                to={child.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'py-[7px] pr-2.5 pl-[38px] text-[13px]',
                  navSubLink(active),
                  !active && 'text-nav-text',
                )}
              >
                {child.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** O grupo no menu recolhido: o ícone abre a lista flutuante ao lado. */
export function SidebarGroupFlyout({ group, current }: SidebarGroupProps) {
  const [open, setOpen] = usePanelOpen();
  const hasCurrent = isEntryCurrent(group, current);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <NavTooltip label={group.label} disabled={open}>
        <Popover.Trigger
          aria-label={
            hasCurrent && current
              ? `${group.label}, você está em ${current.label}`
              : group.label
          }
          data-current={hasCurrent || undefined}
          className={navIcon(hasCurrent || open)}
        >
          <Icon name={group.icon} size={22} />
        </Popover.Trigger>
      </NavTooltip>
      <FloatingPanel
        label={group.label}
        side="right"
        align="start"
        sideOffset={10}
        className="w-[248px]"
      >
        <p className="mb-1 border-b border-overlay-divider px-2.5 py-2 font-heading text-sm font-semibold">
          {group.label}
        </p>
        <ul
          aria-label={`Áreas de ${group.label}`}
          className="flex flex-col gap-px"
        >
          {group.children.map((child) => {
            const active = child.to === current?.to;
            return (
              <li key={child.to} className="flex flex-col">
                <Link
                  to={child.to}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'px-2.5 py-2',
                    navSubLink(active),
                    !active && 'text-nav-text',
                  )}
                >
                  {child.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </FloatingPanel>
    </Popover.Root>
  );
}
