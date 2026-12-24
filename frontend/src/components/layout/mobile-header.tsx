import { BrandMark } from '@/components/brand';
import { useAccountTheme } from '@/lib/account/use-account-theme';
import type { ProfileMenu } from '@/lib/navigation/menu';
import type { Person } from '@/lib/session/session';
import { AccountMenu } from './account-menu';
import { NotificationsSheet } from './notifications';
import { ThemeToggle } from './theme-toggle';

interface MobileHeaderProps {
  title: string;
  menu: ProfileMenu;
  person: Person;
}

/** O topo do celular, com o título da tela. */
export function MobileHeader({ title, menu, person }: MobileHeaderProps) {
  const saveTheme = useAccountTheme();
  return (
    <header className="sticky top-(--shell-top) z-20 flex h-14 flex-none items-center gap-2.5 border-b border-surface-border bg-surface px-3.5">
      <BrandMark />
      <h1 className="min-w-0 truncate font-heading text-[19px] font-semibold">
        {title}
      </h1>
      <ThemeToggle
        className="ml-auto flex size-10 flex-none items-center justify-center rounded-lg"
        onChange={saveTheme}
      />
      <NotificationsSheet menu={menu} />
      <AccountMenu menu={menu} person={person} mobile />
    </header>
  );
}
