import { useLocation } from 'react-router';
import { usePerson, useSession } from '@/lib/session/session';
import { findCurrent, matchesPath } from './menu';
import type { MenuLink, ProfileMenu } from './menu';
import { PROFILE_MENUS } from './profile-menus';
import { profileSections } from './profile-sections';

/** O menu da pessoa e a tela aberta. Sem `current`, o endereço não é dela. */
export function useCurrentPage(): {
  menu: ProfileMenu;
  current: MenuLink | undefined;
} {
  const { session } = useSession();
  const { pathname } = useLocation();
  const menu = PROFILE_MENUS[usePerson().profile];
  const current = findCurrent(menu, pathname);
  if (!session || current?.to !== menu.profile) return { menu, current };

  // As seções do Meu perfil mudam com o papel na clínica aberta.
  const path = pathname.replace(/\/+$/, '');
  const exists =
    matchesPath(path, menu.profile) ||
    profileSections(session).some(({ sections }) =>
      sections.some(({ id }) => path === `${menu.profile}/${id}`),
    );
  return { menu, current: exists ? current : undefined };
}
