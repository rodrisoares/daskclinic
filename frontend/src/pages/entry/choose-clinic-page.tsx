import { useState } from 'react';
import { Navigate } from 'react-router';
import { ClinicBadge } from '@/components/clinic-badge';
import { EntryPage } from '@/components/entry/entry-page';
import { EntryHeading } from '@/components/entry/entry-heading';
import { Icon } from '@/components/icon';
import { Spinner } from '@/components/ui/spinner';
import { StatusTag } from '@/components/ui/status-tag';
import { useNotify } from '@/hooks/use-notify';
import { useSignOut } from '@/hooks/use-sign-out';
import { formatRecent } from '@/lib/format/format';
import { unreadText, useBell } from '@/lib/notifications/use-bell';
import { firstNameOf } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';

function UnreadTag({ count }: { count: number }) {
  if (count === 0) {
    return <StatusTag className="self-start">Nenhum aviso novo</StatusTag>;
  }
  return (
    <StatusTag className="self-start bg-brand text-brand-foreground">
      <Icon name="bell" size={13} strokeWidth={2} />
      {unreadText(count)}
    </StatusTag>
  );
}

/** Em qual clínica entrar: depois do login e em "Ver todas as clínicas". */
export function ChooseClinicPage() {
  const session = useSession();
  const { person, destination, switchedElsewhere, selectClinic } = session;
  const pending = session.session?.pending;
  const { signOut } = useSignOut();
  const unread = useBell().data?.unreadByClinic;
  const notify = useNotify();
  const [required] = useState(pending === 'CHOOSE_CLINIC');
  const [choosing, setChoosing] = useState<string | null>(null);
  const [chosen, setChosen] = useState(false);
  // Quem está numa clínica bloqueada vem aqui trocar.
  const canChoose =
    !pending || pending === 'CHOOSE_CLINIC' || pending === 'CLINIC_BLOCKED';

  if (
    !person ||
    chosen ||
    // Quem entrou de novo em outra aba ainda precisa escolher, e é aqui.
    (switchedElsewhere && pending !== 'CHOOSE_CLINIC') ||
    person.clinics.length < 2 ||
    !canChoose ||
    // A clínica foi escolhida em outra aba.
    (required && !pending && !choosing)
  ) {
    return <Navigate to={destination} replace />;
  }

  const choose = async (clinicId: string) => {
    if (choosing) return;
    setChoosing(clinicId);
    try {
      await selectClinic(clinicId);
      setChosen(true);
    } catch (error) {
      setChoosing(null);
      notify.apiError(error);
    }
  };

  return (
    <EntryPage title="Escolher a clínica" width="xl">
      <EntryHeading
        title={`Olá, ${firstNameOf(person.name)}. Em qual clínica você quer entrar?`}
      >
        Você tem acesso a {person.clinics.length} clínicas. Dá para trocar a
        qualquer momento pelo seletor no topo, sem sair.
      </EntryHeading>
      <ul className="flex flex-col gap-2.5">
        {person.clinics.map((clinic) => (
          <li key={clinic.id}>
            <button
              type="button"
              aria-disabled={choosing !== null || undefined}
              onClick={() => void choose(clinic.id)}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-surface-border bg-surface p-4 text-left hover:border-brand hover:bg-surface-hover"
            >
              <ClinicBadge
                clinic={clinic}
                className="size-12 rounded-xl text-base"
              />
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="font-heading font-semibold">
                  {clinic.name}
                </span>
                <span className="text-[13px] text-subtle">{clinic.role}</span>
                {unread && <UnreadTag count={unread[clinic.id] ?? 0} />}
                {clinic.lastAccessAt && (
                  <span className="text-xs text-muted-foreground">
                    Último acesso: {formatRecent(new Date(clinic.lastAccessAt))}
                  </span>
                )}
              </span>
              <span className="text-link">
                {choosing === clinic.id ? (
                  <Spinner className="size-5" />
                ) : (
                  <Icon name="chevronRight" size={20} strokeWidth={2} />
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="text-center text-sm text-subtle">
        Não é você?{' '}
        <button
          type="button"
          onClick={signOut}
          className="font-medium text-link underline hover:no-underline"
        >
          Entrar com outra conta
        </button>
      </p>
    </EntryPage>
  );
}
