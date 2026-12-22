import { useId } from 'react';
import { Icon } from '@/components/icon';
import type { ProfileMenu } from '@/lib/navigation/menu';
import { useAccountTheme } from '@/lib/account/use-account-theme';
import { useSession } from '@/lib/session/session';
import type { Person } from '@/lib/session/session';
import { AccountMenu } from './account-menu';
import { ClinicSwitcher } from './clinic-switcher';
import { NotificationsPopover } from './notifications';
import { ThemeToggle } from './theme-toggle';
import { useClinicSwitch } from './use-clinic-switch';

/** A busca da barra do topo. O campo é o das telas; a procura ainda não existe. */
function TopbarSearch({ placeholder }: { placeholder: string }) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className="flex h-[38px] max-w-[444px] min-w-0 flex-[1_1_200px] items-center gap-2 rounded-md bg-search px-3 text-muted-foreground ring-1 ring-input-border ring-inset focus-within:ring-2 focus-within:ring-ring"
    >
      <Icon name="search" size={16} />
      <span className="sr-only">Buscar</span>
      <input
        id={id}
        type="search"
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-sm text-ellipsis text-foreground outline-none placeholder:text-muted-foreground"
      />
    </label>
  );
}

interface TopbarProps {
  menu: ProfileMenu;
  person: Person;
}

/** A barra do topo do computador, à vista enquanto a página rola. */
export function Topbar({ menu, person }: TopbarProps) {
  const { clinic } = useSession();
  const saveTheme = useAccountTheme();
  const switchClinic = useClinicSwitch(menu.home);
  return (
    <header className="sticky top-0 z-20 flex min-h-16 flex-none items-center gap-4 border-b border-surface-border bg-surface px-6 py-3">
      {clinic ? (
        <ClinicSwitcher
          clinics={person.clinics}
          clinic={clinic}
          onSelect={switchClinic}
        />
      ) : (
        <span className="inline-flex h-[38px] items-center gap-2 rounded-md bg-surface-active px-3 font-heading text-sm font-semibold whitespace-nowrap text-info-text">
          <Icon name="shield" size={16} strokeWidth={2} />
          DaskClinic · Plataforma
        </span>
      )}
      <TopbarSearch
        placeholder={
          clinic
            ? 'Buscar paciente por nome, CPF ou celular'
            : 'Buscar clínica por nome, CNPJ ou e-mail do titular'
        }
      />
      <div className="ml-auto flex items-center gap-3">
        <ThemeToggle
          className="flex size-10 flex-none items-center justify-center rounded-full border border-control-border bg-control text-foreground"
          onChange={saveTheme}
        />
        <NotificationsPopover menu={menu} />
        <AccountMenu menu={menu} person={person} />
      </div>
    </header>
  );
}
