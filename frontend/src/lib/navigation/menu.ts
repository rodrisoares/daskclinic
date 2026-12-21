import type { IconName } from '@/components/icon';

export interface MenuLink {
  label: string;
  to: string;
}

export interface MenuItem extends MenuLink {
  icon: IconName;
  /** O nome na barra de baixo do celular, quando o do menu não cabe. */
  shortLabel?: string;
}

export interface MenuGroup {
  label: string;
  icon: IconName;
  children: MenuLink[];
}

export type MenuEntry = MenuItem | MenuGroup;

export interface ProfileMenu {
  /** A tela inicial do perfil. */
  home: string;
  entries: MenuEntry[];
  /** Os itens da barra de baixo do celular. Os outros vão para "Mais". */
  bar: string[];
  /** Telas fora do menu: Meu perfil, avisos e ajuda. */
  pages: MenuLink[];
  profile: string;
  notificationSettings: string;
  notifications: string;
  /** "Ajuda e suporte". A equipe da plataforma não tem. */
  help: HelpLink[];
}

export interface HelpLink extends MenuLink {
  icon: IconName;
}

export function isGroup(entry: MenuEntry): entry is MenuGroup {
  return 'children' in entry;
}

/** Se o endereço é o do link ou de uma tela dentro dele. */
export function matchesPath(to: string, pathname: string): boolean {
  const path = pathname.replace(/\/+$/, '');
  return path === to || path.startsWith(`${to}/`);
}

/** O link do menu ou das outras telas a que o endereço pertence. */
export function findCurrent(
  menu: ProfileMenu,
  pathname: string,
): MenuLink | undefined {
  const links: MenuLink[] = [
    ...menu.entries.flatMap((entry) =>
      isGroup(entry) ? entry.children : [entry],
    ),
    ...menu.pages,
  ];
  // O mais específico ganha: "Meus chamados" fica dentro da central de ajuda.
  return links
    .filter((link) => matchesPath(link.to, pathname))
    .sort((a, b) => b.to.length - a.to.length)[0];
}

/** Se a tela atual é o item, ou uma das áreas do grupo. */
export function isEntryCurrent(
  entry: MenuEntry,
  current: MenuLink | undefined,
): boolean {
  if (!current) return false;
  return isGroup(entry)
    ? entry.children.some((child) => child.to === current.to)
    : entry.to === current.to;
}

/** A barra de baixo do celular e o que sobra para "Mais", na ordem do menu. */
export function splitForMobile(menu: ProfileMenu): {
  bar: MenuEntry[];
  more: MenuEntry[];
} {
  return {
    bar: menu.entries.filter((entry) => menu.bar.includes(entry.label)),
    more: menu.entries.filter((entry) => !menu.bar.includes(entry.label)),
  };
}
