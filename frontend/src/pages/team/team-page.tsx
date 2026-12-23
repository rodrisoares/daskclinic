import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/screen-state';
import { Segmented } from '@/components/ui/segmented';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { useNotify } from '@/hooks/use-notify';
import { useNow } from '@/hooks/use-now';
import { useSavePreference } from '@/lib/account/use-save-preference';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { PLATFORM_TIME_ZONE } from '@/lib/notifications/notification-times';
import { useSession } from '@/lib/session/session';
import type { ClinicRole, ListView } from '@/lib/session/session-api';
import { attends, dateText, freeSeats, peopleOf } from '@/lib/team/people';
import type { TeamPerson } from '@/lib/team/people';
import type { PersonActionId, TeamViewer } from '@/lib/team/person-actions';
import { teamApi } from '@/lib/team/team-api';
import type { TeamView } from '@/lib/team/team-api';
import { requirementOf } from '@/lib/team/two-factor-rules';
import { useTeam, useTeamAction } from '@/lib/team/use-team';
import { PlaceholderPage } from '@/pages/placeholder-page';
import { AddPersonDialog } from './add-person-dialog';
import { EditPersonDialog } from './edit-person-dialog';
import {
  AttendanceDialog,
  DeactivateDialog,
  DisableTwoFactorDialog,
  NewInviteDialog,
  ReactivateDialog,
  RoleDialog,
} from './person-dialogs';
import { RequireTwoFactorDialog } from './require-two-factor-dialog';
import { TeamCards } from './team-cards';
import {
  AttendancePanel,
  NotHolderNote,
  RequireTwoFactor,
  TeamAttention,
  TeamSummary,
} from './team-parts';
import { TeamTable } from './team-table';
import { TempPasswordDialog } from './temp-password-dialog';

const VIEWS = [
  { value: 'CARDS', label: 'Cartões' },
  { value: 'TABLE', label: 'Tabela' },
] as const satisfies readonly { value: ListView; label: string }[];

/** As ações que abrem uma janela. */
type DialogKind = PersonActionId | 'attendance';

interface OpenDialog {
  kind: DialogKind;
  /** Como a pessoa estava ao abrir: a lista pode mudar por trás. */
  person: TeamPerson;
  /** Muda a cada abertura, para a janela começar do zero. */
  round: number;
}

function Loading() {
  return (
    <div className="flex flex-col gap-4">
      <LoadingLabel />
      <Skeleton className="h-64 rounded-[14px]" />
      <div className="grid grid-cols-1 gap-3 @min-[640px]:grid-cols-2 @min-[960px]:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <Skeleton key={item} className="h-56 rounded-[14px]" />
        ))}
      </div>
    </div>
  );
}

function Team({ team, viewer }: { team: TeamView; viewer: TeamViewer }) {
  const { session, clinic } = useSession();
  const notify = useNotify();
  const now = useNow();
  const run = useTeamAction();
  const timeZone = clinic?.timezone ?? PLATFORM_TIME_ZONE;
  const people = useMemo(() => peopleOf(team), [team]);
  const me = people.find(({ member }) => member?.isMe);
  const listRef = useRef<HTMLDivElement>(null);
  const [adding, setAdding] = useState({ open: false, round: 0 });
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const [chosenView, setChosenView] = useState<ListView | null>(null);
  const [ruleDialog, setRuleDialog] = useState<{
    role: ClinicRole;
    turningOn: boolean;
    open: boolean;
    round: number;
  } | null>(null);
  const saveView = useSavePreference('teamView', () => setChosenView(null));
  const view = chosenView ?? session?.user.teamView ?? 'CARDS';

  const openDialog = (kind: DialogKind, person: TeamPerson) => {
    setDialog((before) => ({ kind, person, round: (before?.round ?? 0) + 1 }));
    setIsOpen(true);
  };

  /** As ações de um clique só. O aviso curto conta o que aconteceu. */
  const runNow = async (
    id: PersonActionId,
    person: TeamPerson,
    action: () => Promise<TeamView>,
    done: (next: TeamView) => string,
  ) => {
    if (running) return;
    setRunning(`${id}:${person.id}`);
    try {
      const next = await run(action);
      notify.success(done(next));
      // O botão clicado pode ter sumido com o cartão.
      if (!next.invites.some((invite) => invite.id === person.id)) {
        listRef.current?.focus({ preventScroll: true });
      }
    } catch (error) {
      const isSeat = error instanceof ApiError && error.code === 'NO_FREE_SEAT';
      // Sem vaga livre, a janela explica e deixa aumentar.
      if (isSeat && id === 'new-invite') openDialog('new-invite', person);
      else notify.apiError(error);
    } finally {
      setRunning(null);
    }
  };

  const act = (id: PersonActionId, person: TeamPerson) => {
    const { name, email, takesSeat } = person;
    if (id === 'resend') {
      void runNow(
        id,
        person,
        () => teamApi.resendInvite(person.id),
        () =>
          `Convite reenviado para ${email}. O link novo vale 7 dias; o anterior para de funcionar.`,
      );
    } else if (id === 'cancel-invite') {
      void runNow(
        id,
        person,
        () => teamApi.cancelInvite(person.id),
        () =>
          `Convite de ${name} cancelado. O link para de funcionar.${takesSeat ? ' A vaga fica livre; a fatura não muda.' : ''}`,
      );
    } else if (id === 'discard-invite') {
      void runNow(
        id,
        person,
        () => teamApi.cancelInvite(person.id),
        () => `Convite de ${name} descartado.`,
      );
    } else if (
      id === 'new-invite' &&
      !(attends(person.role, person.alsoAttends) && freeSeats(team.seats) === 0)
    ) {
      void runNow(
        id,
        person,
        () => teamApi.resendInvite(person.id),
        ({ invites }) => {
          const sent = invites.find((invite) => invite.id === person.id);
          return `Convite novo enviado para ${email}.${sent ? ` Vale até ${dateText(sent.expiresAt, timeZone)}.` : ''}`;
        },
      );
    } else openDialog(id, person);
  };

  const attendance = () => me && openDialog('attendance', me);
  const requirements = team.twoFactorRequirements;
  const list = {
    ...{ people, viewer, now, timeZone, running, requirements },
    onAction: act,
  };
  const shared = dialog && {
    open: isOpen,
    onClose: () => setIsOpen(false),
    person: dialog.person,
    seats: team.seats,
    viewer,
  };

  return (
    <>
      <TeamAttention
        {...{ people, viewer, timeZone, running }}
        onSend={(person) => act('new-invite', person)}
      />
      <RequireTwoFactor
        {...{ people, now, timeZone, requirements }}
        onChange={(role) =>
          setRuleDialog((before) => ({
            role,
            turningOn: !requirementOf(requirements, role),
            open: true,
            round: (before?.round ?? 0) + 1,
          }))
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 basis-72 text-sm leading-[1.45] text-label">
          {viewer.isHolder
            ? 'Você é titular da clínica: convida, cria, edita os dados e muda o papel de qualquer pessoa, inclusive de outros donos, e ajusta as permissões da recepção e dos profissionais.'
            : `Você é dono(a): convida, edita os dados, muda o papel, ajusta as permissões e desativa recepção e profissionais. Mexer em donos é só com quem é titular${viewer.holderName ? `, ${viewer.holderName}` : ''}.`}
        </p>
        <Button
          className="max-md:h-12 max-md:w-full"
          onClick={() =>
            setAdding(({ round }) => ({ open: true, round: round + 1 }))
          }
        >
          <Icon name="plus" strokeWidth={2} />
          Adicionar pessoa
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
        <span className="text-[13px] leading-[1.4] text-subtle">
          O sistema lembra a sua escolha e abre a lista do mesmo jeito da
          próxima vez.
        </span>
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="text-sm font-medium">
            Ver em
          </span>
          <Segmented
            label="Ver os usuários em"
            options={VIEWS}
            value={view}
            onChange={(next) => {
              if (next === view) return;
              setChosenView(next);
              saveView(next);
            }}
          />
        </div>
      </div>
      <div
        ref={listRef}
        tabIndex={-1}
        className="flex min-w-0 flex-col gap-4 outline-none"
      >
        {view === 'CARDS' ? (
          <TeamCards {...list} onAttendance={attendance} />
        ) : (
          <>
            <TeamTable {...list} />
            {!viewer.isHolder && <NotHolderNote {...viewer} />}
            {me && (
              <AttendancePanel on={me.alsoAttends} onChange={attendance} />
            )}
          </>
        )}
      </div>

      {adding.round > 0 && (
        <AddPersonDialog
          key={`add-${adding.round}`}
          open={adding.open}
          onClose={() => setAdding(({ round }) => ({ open: false, round }))}
          seats={team.seats}
          viewer={viewer}
        />
      )}
      {ruleDialog && (
        <RequireTwoFactorDialog
          key={`2fa-${ruleDialog.round}`}
          {...{ role: ruleDialog.role, turningOn: ruleDialog.turningOn }}
          open={ruleDialog.open}
          onClose={() =>
            setRuleDialog((before) => before && { ...before, open: false })
          }
          people={people}
        />
      )}
      {dialog && shared && (
        <PersonDialog
          key={dialog.round}
          required={
            requirementOf(requirements, dialog.person.role) !== undefined
          }
          kind={dialog.kind}
          timeZone={timeZone}
          {...shared}
        />
      )}
    </>
  );
}

function PersonDialog({
  kind,
  timeZone,
  required,
  ...props
}: Parameters<typeof RoleDialog>[0] & {
  kind: DialogKind;
  timeZone: string;
  required: boolean;
}) {
  if (kind === 'edit')
    return <EditPersonDialog {...props} timeZone={timeZone} />;
  if (kind === 'role') return <RoleDialog {...props} />;
  if (kind === 'deactivate') return <DeactivateDialog {...props} />;
  if (kind === 'reactivate') return <ReactivateDialog {...props} />;
  if (kind === 'two-factor') {
    return <DisableTwoFactorDialog {...props} required={required} />;
  }
  if (kind === 'temp-password') return <TempPasswordDialog {...props} />;
  if (kind === 'attendance') return <AttendanceDialog {...props} />;
  if (kind === 'new-invite') {
    return <NewInviteDialog {...props} timeZone={timeZone} />;
  }
  return null;
}

function OwnerTeamPage({ isHolder }: { isHolder: boolean }) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const { reload } = useSession();
  const query = useTeam();
  const { data, error } = query;
  const lostRole = error instanceof ApiError && error.code === 'FORBIDDEN';

  // Alguém mudou o papel desta pessoa com a tela aberta.
  useEffect(() => {
    if (lostRole) void reload();
  }, [lostRole, reload]);

  const viewer: TeamViewer = {
    isHolder: data?.members.find(({ isMe }) => isMe)?.isHolder ?? isHolder,
    holderName: data?.holderName ?? null,
  };

  return (
    <div className="@container flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        {isDesktop && (
          <h1 className="font-heading text-2xl leading-tight font-semibold">
            Usuários
          </h1>
        )}
        <p className="max-w-[820px] text-sm leading-[1.45] text-nav-text">
          Quem entra na clínica e com que papel. Contas só se criam aqui; quem
          tem agenda aparece em Configurações › Profissionais.
        </p>
      </div>
      {!data && query.isError ? (
        <div className="rounded-xl border border-surface-border bg-surface">
          <ErrorState
            description={errorMessage(error)}
            retrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        </div>
      ) : (
        <>
          <TeamSummary
            seats={data?.seats}
            people={data && peopleOf(data)}
            requirements={data?.twoFactorRequirements}
            viewer={viewer}
          />
          {data ? <Team team={data} viewer={viewer} /> : <Loading />}
        </>
      )}
    </div>
  );
}

/** Administração › Usuários: a equipe da clínica aberta. Só para donos. */
export function TeamPage() {
  const { session } = useSession();
  const clinic = session?.clinics.find(
    ({ id }) => id === session.activeClinicId,
  );
  if (clinic?.role !== 'OWNER') return <PlaceholderPage />;
  // Outra clínica recomeça a tela, sem as janelas e os filtros da anterior.
  return <OwnerTeamPage key={clinic.id} isHolder={clinic.isHolder} />;
}
