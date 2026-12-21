import { Popover } from '@base-ui/react/popover';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { usePanelOpen } from '@/hooks/use-panel-open';
import type { HelpLink, MenuLink } from '@/lib/navigation/menu';
import { cn } from '@/lib/utils';
import { FloatingPanel } from './floating-panel';
import { navIcon, navRow, navSubLink } from './nav-styles';
import { NavTooltip } from './nav-tooltip';

interface SidebarHelpProps {
  links: HelpLink[];
  current: MenuLink | undefined;
  collapsed: boolean;
}

/** "Ajuda e suporte", no pé do menu: a lista abre ao lado. */
export function SidebarHelp({ links, current, collapsed }: SidebarHelpProps) {
  const [open, setOpen] = usePanelOpen();
  const active = open || links.some((link) => link.to === current?.to);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      {collapsed ? (
        <NavTooltip label="Ajuda e suporte" disabled={open}>
          <Popover.Trigger
            aria-label="Ajuda e suporte"
            className={navIcon(active)}
          >
            <Icon name="help" size={22} />
          </Popover.Trigger>
        </NavTooltip>
      ) : (
        <Popover.Trigger className={navRow(active)}>
          <Icon name="help" />
          <span className="min-w-0 flex-1">Ajuda e suporte</span>
          <Icon name="chevronRight" size={16} />
        </Popover.Trigger>
      )}
      <FloatingPanel
        label="Ajuda e suporte"
        side="right"
        align="end"
        sideOffset={collapsed ? 10 : 14}
        className="w-[280px]"
      >
        <p className="mb-1 flex flex-col gap-0.5 border-b border-overlay-divider px-2.5 py-2">
          <span className="font-heading text-sm font-semibold">
            Ajuda e suporte
          </span>
          <span className="text-xs text-subtle">
            Artigos, chamados e o tour do sistema.
          </span>
        </p>
        <ul aria-label="Ajuda e suporte" className="flex flex-col gap-px">
          {links.map((link) => {
            const isCurrent = link.to === current?.to;
            return (
              <li key={link.to} className="flex flex-col">
                <Link
                  to={link.to}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-2.5 px-2.5 py-2',
                    navSubLink(isCurrent),
                  )}
                >
                  <Icon name={link.icon} />
                  {link.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </FloatingPanel>
    </Popover.Root>
  );
}
