import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { BrandMark, BrandName } from '@/components/brand';
import { Icon } from '@/components/icon';
import { UserAvatar } from '@/components/user-avatar';
import type { MenuLink, ProfileMenu } from '@/lib/navigation/menu';
import { isGroup } from '@/lib/navigation/menu';
import type { Person } from '@/lib/session/session';
import { cn } from '@/lib/utils';
import { navIcon, navRow } from './nav-styles';
import { NavTooltip } from './nav-tooltip';
import { SidebarGroup, SidebarGroupFlyout } from './sidebar-group';
import { SidebarHelp } from './sidebar-help';

interface SidebarProps {
  menu: ProfileMenu;
  person: Person;
  current: MenuLink | undefined;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
}

/**
 * O menu lateral: aberto, com ícones e nomes, ou recolhido, só com os ícones.
 * Fica parado enquanto a página rola. Numa janela baixa, só a lista rola, e o pé
 * continua à vista.
 */
export function Sidebar({
  menu,
  person,
  current,
  collapsed,
  onCollapsedChange,
}: SidebarProps) {
  const toggleRef = useRef<HTMLButtonElement>(null);
  const toggled = useRef(false);

  // O botão muda de lugar ao trocar de modo, e o foco vai junto.
  useEffect(() => {
    if (toggled.current) toggleRef.current?.focus();
    toggled.current = false;
  }, [collapsed]);

  // Numa janela baixa, a lista rola até o item da tela atual.
  const listRef = useRef<HTMLUListElement>(null);
  const currentPath = current?.to;
  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-current="page"], [data-current]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [currentPath, collapsed]);

  const toggle = () => {
    toggled.current = true;
    onCollapsedChange(!collapsed);
  };

  const inProfile = current?.to.startsWith(menu.profile) ?? false;

  if (collapsed) {
    return (
      <nav
        aria-label="Menu principal"
        className="sticky top-(--shell-top) z-30 flex h-[calc(100svh-var(--shell-top))] w-16 flex-none flex-col items-center gap-1 border-r border-surface-border bg-surface-nav py-3"
      >
        <BrandMark className="mb-3 size-9 rounded-lg text-lg" />
        <ul
          ref={listRef}
          className="flex min-h-0 w-full flex-1 [scrollbar-width:none] flex-col items-center gap-1 overflow-y-auto py-1"
        >
          {menu.entries.map((entry) => (
            <li key={entry.label} className="flex">
              {isGroup(entry) ? (
                <SidebarGroupFlyout group={entry} current={current} />
              ) : (
                <NavTooltip label={entry.label}>
                  <Link
                    to={entry.to}
                    aria-label={entry.label}
                    aria-current={entry.to === current?.to ? 'page' : undefined}
                    className={navIcon(entry.to === current?.to)}
                  >
                    <Icon name={entry.icon} size={22} />
                  </Link>
                </NavTooltip>
              )}
            </li>
          ))}
        </ul>
        <div className="flex flex-col items-center gap-1 border-t border-surface-border pt-2">
          {menu.help.length > 0 && (
            <SidebarHelp links={menu.help} current={current} collapsed />
          )}
          <NavTooltip label="Meu perfil">
            <Link
              to={menu.profile}
              aria-label={`Meu perfil, ${person.name}`}
              aria-current={inProfile ? 'page' : undefined}
              className={navIcon(inProfile)}
            >
              <UserAvatar
                initials={person.initials}
                color={person.color}
                photo={person.photo}
                className="size-[30px] text-[11px]"
              />
            </Link>
          </NavTooltip>
          <NavTooltip label="Abrir menu">
            <button
              ref={toggleRef}
              type="button"
              aria-label="Abrir menu"
              aria-expanded={false}
              onClick={toggle}
              className={navIcon(false)}
            >
              <Icon name="expand" size={22} />
            </button>
          </NavTooltip>
        </div>
      </nav>
    );
  }

  return (
    <nav
      aria-label="Menu principal"
      className="sticky top-(--shell-top) z-30 flex h-[calc(100svh-var(--shell-top))] w-[232px] flex-none flex-col gap-0.5 border-r border-surface-border bg-surface-nav px-3 py-4"
    >
      <div className="flex items-center gap-2 px-2 pt-1 pb-[18px]">
        <BrandMark />
        <BrandName />
      </div>
      {/* A folga dos lados é para o anel de foco não ser cortado pela rolagem. */}
      <ul
        ref={listRef}
        className="-mx-1 -mt-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-1"
      >
        {menu.entries.map((entry) => (
          <li key={entry.label} className="flex flex-col gap-0.5">
            {isGroup(entry) ? (
              <SidebarGroup group={entry} current={current} />
            ) : (
              <Link
                to={entry.to}
                aria-current={entry.to === current?.to ? 'page' : undefined}
                className={navRow(entry.to === current?.to)}
              >
                <Icon name={entry.icon} />
                {entry.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-0.5 border-t border-surface-border pt-2.5">
        {menu.help.length > 0 && (
          <SidebarHelp links={menu.help} current={current} collapsed={false} />
        )}
        <Link
          to={menu.profile}
          title="Meu perfil"
          aria-current={inProfile ? 'page' : undefined}
          className={cn(navRow(inProfile), 'py-2 font-normal text-foreground')}
        >
          <UserAvatar
            initials={person.initials}
            color={person.color}
            photo={person.photo}
          />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-[13px] font-medium">
              {person.name}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {person.role}
            </span>
            <span className="sr-only">, abrir Meu perfil</span>
          </span>
        </Link>
        <button
          ref={toggleRef}
          type="button"
          aria-expanded
          onClick={toggle}
          className={navRow(false)}
        >
          <Icon name="collapse" />
          Recolher menu
        </button>
      </div>
    </nav>
  );
}
