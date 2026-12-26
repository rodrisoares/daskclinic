import { useId, useState } from 'react';
import { useNavigate } from 'react-router';
import { Icon } from '@/components/icon';
import { PatientSearch } from '@/components/patients/patient-search';
import type { ProfileMenu } from '@/lib/navigation/menu';
import { useAccountTheme } from '@/lib/account/use-account-theme';
import { usePatientAccess } from '@/lib/patients/patient-access';
import type { PatientsState } from '@/lib/patients/patient-filters';
import { patientPath, PATIENTS_PATH } from '@/lib/patients/paths';
import { clinicsSearchPath } from '@/lib/platform/paths';
import { useSession } from '@/lib/session/session';
import type { Person } from '@/lib/session/session';
import { AccountMenu } from './account-menu';
import { ClinicSwitcher } from './clinic-switcher';
import { NotificationsPopover } from './notifications';
import { ThemeToggle } from './theme-toggle';
import { useClinicSwitch } from './use-clinic-switch';

/** Os pacientes da clínica aberta. O Enter leva a busca para a lista. */
function ClinicSearch() {
  const navigate = useNavigate();
  const { canEdit } = usePatientAccess();
  const openList = (state: PatientsState) =>
    void navigate(PATIENTS_PATH, { state });
  return (
    <div role="search" className="flex max-w-[444px] min-w-0 flex-[1_1_200px]">
      <PatientSearch
        floating
        label="Buscar paciente"
        placeholder="Buscar paciente por nome, CPF ou celular"
        onPick={({ id }) => void navigate(patientPath(id))}
        onSubmit={(search) => openList({ filters: { search } })}
        emptyAction={
          canEdit
            ? (close) => (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    openList({ newPatient: true });
                  }}
                  className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm font-medium text-link hover:bg-surface-hover"
                >
                  <Icon name="plus" size={16} strokeWidth={2} />
                  Cadastrar novo paciente
                </button>
              )
            : undefined
        }
      />
    </div>
  );
}

/** Na plataforma, o Enter leva à lista de clínicas. */
function PlatformSearch() {
  const navigate = useNavigate();
  const id = useId();
  const [text, setText] = useState('');
  return (
    <form
      role="search"
      className="flex max-w-[444px] min-w-0 flex-[1_1_200px]"
      onSubmit={(event) => {
        event.preventDefault();
        const search = text.trim();
        if (!search) return;
        void navigate(clinicsSearchPath(search));
        // Dali em diante, vale o campo da lista.
        setText('');
      }}
    >
      <label
        htmlFor={id}
        className="flex h-[38px] min-w-0 flex-1 items-center gap-2 rounded-md bg-search px-3 text-muted-foreground ring-1 ring-input-border ring-inset focus-within:ring-2 focus-within:ring-ring"
      >
        <Icon name="search" size={16} />
        <span className="sr-only">Buscar</span>
        <input
          id={id}
          type="search"
          value={text}
          maxLength={100}
          onChange={(event) => setText(event.target.value)}
          placeholder="Buscar clínica por nome, CNPJ ou e-mail do titular"
          className="min-w-0 flex-1 bg-transparent text-sm text-ellipsis text-foreground outline-none placeholder:text-muted-foreground"
        />
      </label>
    </form>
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
    <header className="sticky top-(--shell-top) z-20 flex min-h-16 flex-none items-center gap-4 border-b border-surface-border bg-surface px-6 py-3">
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
      {/* Ao trocar de clínica, o campo começa vazio. */}
      {clinic ? <ClinicSearch key={clinic.id} /> : <PlatformSearch />}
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
