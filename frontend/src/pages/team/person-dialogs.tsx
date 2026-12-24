import { useState } from 'react';
import { ConfirmIdentityDialog } from '@/components/two-factor/confirm-identity-dialog';
import { Icon } from '@/components/icon';
import { Notice } from '@/components/ui/notice';
import { useNotify } from '@/hooks/use-notify';
import { seatsText } from '@/lib/plan/plan-prices';
import { firstNameOf } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import type { ClinicRole } from '@/lib/session/session-api';
import {
  attends,
  dateText,
  freeSeats,
  lacksSeat,
  ROLE_IN_TEXT,
  ROLE_NAMES,
} from '@/lib/team/people';
import type { TeamPerson } from '@/lib/team/people';
import type { TeamViewer } from '@/lib/team/person-actions';
import { teamApi } from '@/lib/team/team-api';
import type { TeamSeats } from '@/lib/team/team-api';
import { ROLE_GROUP } from '@/lib/team/two-factor-rules';
import { useTeamAction } from '@/lib/team/use-team';
import { ActionDialog } from './action-dialog';
import { RoleOptions } from './role-options';
import { SeatBlock } from './seat-block';

export interface PersonDialogProps {
  open: boolean;
  onClose: () => void;
  person: TeamPerson;
  seats: TeamSeats;
  viewer: TeamViewer;
}

/** Como pagar menos, depois de uma vaga ficar livre. */
const payLess = ({ isHolder, holderName }: TeamViewer) =>
  isHolder
    ? 'Para pagar menos, diminua a quantidade em Meu plano; vale a partir do ciclo seguinte.'
    : `Para pagar menos, quem é titular${holderName ? `, ${holderName},` : ''} diminui a quantidade em Meu plano; vale a partir do ciclo seguinte.`;

const REQUEST_CANCELED = 'O pedido de titularidade aberto será cancelado.';

export function RoleDialog({
  open,
  onClose,
  person,
  seats,
  viewer,
}: PersonDialogProps) {
  const run = useTeamAction();
  const notify = useNotify();
  const [role, setRole] = useState<ClinicRole>(person.role);
  const isSame = role === person.role;
  const had = attends(person.role, person.alsoAttends);
  const will = attends(role, false);
  const needsSeat = !isSame && will && !had;

  const effects = isSame
    ? []
    : [
        `O acesso muda na hora, para o que o papel de ${ROLE_NAMES[role].toLowerCase()} permite.`,
        ...(needsSeat
          ? ['A pessoa ganha agenda e passa a ocupar uma vaga.']
          : []),
        ...(person.member?.hasOwnershipRequest ? [REQUEST_CANCELED] : []),
        ...(had && !will
          ? [
              'A pessoa perde a agenda. A vaga dela fica livre; a fatura não muda.',
            ]
          : []),
        'A mudança fica na auditoria.',
      ];

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Mudar o papel de ${person.name}`}
      effects={effects}
      after={
        needsSeat && (
          <SeatBlock
            seats={seats}
            viewer={viewer}
            who="A pessoa passa a ocupar {v}."
          />
        )
      }
      confirmLabel="Mudar papel"
      disabled={isSame || lacksSeat(needsSeat, seats)}
      onConfirm={async () => {
        await run(() => teamApi.changeRole(person.id, role));
        onClose();
        notify.success(`${person.name} agora é ${ROLE_IN_TEXT[role]}.`);
      }}
    >
      <RoleOptions
        label="Novo papel"
        value={role}
        onChange={setRole}
        ownerDisabled={!viewer.isHolder}
        professionalDetail="Agenda e fichas dos próprios pacientes."
      />
    </ActionDialog>
  );
}

export function DeactivateDialog({
  open,
  onClose,
  person,
  seats,
  viewer,
}: PersonDialogProps) {
  const run = useTeamAction();
  const notify = useNotify();
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Desativar ${person.name}?`}
      effects={[
        'O acesso cai na hora, em todos os aparelhos.',
        ...(person.member?.hasOwnershipRequest ? [REQUEST_CANCELED] : []),
        ...(person.takesSeat
          ? [
              `A vaga dessa pessoa fica livre na hora. A fatura não muda: a clínica continua com ${seatsText(seats.total)}. ${payLess(viewer)}`,
            ]
          : []),
        'O histórico continua mostrando quem fez cada coisa.',
      ]}
      after={
        <p className="text-[13px] text-subtle">
          Dá para reativar quando quiser, com o mesmo login e o histórico.
        </p>
      }
      confirmLabel="Desativar agora"
      danger
      onConfirm={async () => {
        await run(() => teamApi.deactivate(person.id));
        onClose();
        notify.success(
          `Acesso de ${person.name} desativado.${person.takesSeat ? ' A vaga ficou livre.' : ''}`,
        );
      }}
    />
  );
}

export function ReactivateDialog({
  open,
  onClose,
  person,
  seats,
  viewer,
}: PersonDialogProps) {
  const run = useTeamAction();
  const notify = useNotify();
  const needsSeat = attends(person.role, person.alsoAttends);
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Reativar ${person.name}?`}
      effects={[
        'A pessoa volta a entrar com o mesmo login e o mesmo histórico.',
        ...(needsSeat ? ['Ganha agenda de novo.'] : []),
      ]}
      after={
        needsSeat && (
          <SeatBlock
            seats={seats}
            viewer={viewer}
            who="A pessoa volta a ocupar {v}."
          />
        )
      }
      confirmLabel="Reativar"
      disabled={lacksSeat(needsSeat, seats)}
      onConfirm={async () => {
        await run(() => teamApi.reactivate(person.id));
        onClose();
        notify.success(`Acesso de ${person.name} reativado.`);
      }}
    />
  );
}

export function CancelInviteDialog({
  open,
  onClose,
  person,
  onCanceled,
}: PersonDialogProps & {
  /** O cartão do convite sumiu: o foco precisa de outro lugar. */
  onCanceled: () => void;
}) {
  const run = useTeamAction();
  const notify = useNotify();
  const freed = person.takesSeat
    ? ' A vaga fica livre; a fatura não muda.'
    : '';
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Cancelar o convite de ${person.name}?`}
      effects={[
        'O link enviado para de funcionar.',
        ...(person.takesSeat
          ? ['A vaga fica livre na hora. A fatura não muda.']
          : []),
      ]}
      confirmLabel="Cancelar o convite"
      cancelLabel="Manter o convite"
      danger
      onConfirm={async () => {
        await run(() => teamApi.cancelInvite(person.id));
        onClose();
        onCanceled();
        notify.success(
          `Convite de ${person.name} cancelado. O link para de funcionar.${freed}`,
        );
      }}
    />
  );
}

/** Um convite vencido já soltou a vaga: sem outra livre, a janela explica. */
export function NewInviteDialog({
  open,
  onClose,
  person,
  seats,
  viewer,
  timeZone,
}: PersonDialogProps & { timeZone: string }) {
  const run = useTeamAction();
  const notify = useNotify();
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={`Enviar convite novo para ${person.name}`}
      effects={[]}
      after={
        <SeatBlock
          seats={seats}
          viewer={viewer}
          who="A pessoa ocupa {v} já com o convite pendente."
        />
      }
      confirmLabel="Enviar convite novo"
      disabled={lacksSeat(true, seats)}
      onConfirm={async () => {
        const { invites } = await run(() => teamApi.resendInvite(person.id));
        onClose();
        const sent = invites.find(({ id }) => id === person.id);
        notify.success(
          `Convite novo enviado para ${person.email}.${sent ? ` Vale até ${dateText(sent.expiresAt, timeZone)}.` : ''}`,
        );
      }}
    />
  );
}

export function DisableTwoFactorDialog({
  open,
  onClose,
  person,
  required,
}: Pick<PersonDialogProps, 'open' | 'onClose' | 'person'> & {
  /** A clínica exige o 2FA do papel da pessoa. */
  required: boolean;
}) {
  const run = useTeamAction();
  const notify = useNotify();
  return (
    <ConfirmIdentityDialog
      open={open}
      onClose={onClose}
      title={`Desligar o 2FA de ${person.name}?`}
      description={
        <div className="flex flex-col gap-3.5">
          <ul className="flex list-disc flex-col gap-1.5 pl-[18px]">
            <li>
              Use só quando a pessoa perdeu o celular e os códigos de
              recuperação. Depois, ela entra só com a senha e pode ligar o 2FA
              de novo em Meu perfil.
            </li>
            <li>{person.name} recebe um aviso de segurança por e-mail.</li>
            <li>A ação fica na auditoria, com você e o horário.</li>
          </ul>
          {required && (
            <Notice tone="warning">
              O 2FA é exigido para {ROLE_GROUP[person.role]}:{' '}
              {firstNameOf(person.name)} configura de novo no próximo login, com
              o celular novo.
            </Notice>
          )}
        </div>
      }
      passwordLabel="Sua senha, para confirmar"
      passwordRequired="Digite a sua senha para confirmar."
      confirmLabel="Desligar o 2FA"
      danger
      onConfirm={async ({ password }) => {
        await run(() => teamApi.disableTwoFactor(person.id, password));
        onClose();
        notify.success(
          `2FA de ${person.name} desligado. A pessoa recebeu um aviso de segurança.`,
        );
      }}
    />
  );
}

/** O "Eu também atendo", com as vagas de antes e de depois. */
export function AttendanceDialog({
  open,
  onClose,
  person,
  seats,
  viewer,
}: PersonDialogProps) {
  const run = useTeamAction();
  const notify = useNotify();
  const { reload } = useSession();
  const [on] = useState(person.alsoAttends);
  const { used, total } = seats;
  const after = on
    ? `${used - 1} de ${total}`
    : `${used + 1} de ${freeSeats(seats) === 0 ? total + 1 : total}`;

  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title={on ? 'Deixar de atender?' : 'Você também atende?'}
      effects={
        on
          ? [
              'Você perde a agenda.',
              'Você continua no papel de dono(a), com todos os acessos.',
            ]
          : [
              'Você ganha agenda, grade de horários e serviços, e passa a ocupar uma vaga.',
              'Depois, complete o perfil e a grade em Meu perfil, e os serviços em Configurações › Profissionais.',
            ]
      }
      after={
        <>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 rounded-xl border border-info-soft-border bg-info-soft px-3.5 py-3">
            <Amount label="Vagas em uso hoje" value={`${used} de ${total}`} />
            <Icon name="arrowRight" size={20} className="text-subtle" />
            <Amount label="Com a mudança" value={after} highlighted />
          </div>
          {on ? (
            <p className="text-xs leading-[1.4] text-subtle">
              A sua vaga fica livre, mas a fatura não muda. {payLess(viewer)}
            </p>
          ) : (
            <SeatBlock
              seats={seats}
              viewer={viewer}
              who="Você passa a ocupar {v}."
            />
          )}
        </>
      }
      confirmLabel={on ? 'Deixar de atender' : 'Ligar e começar a atender'}
      disabled={lacksSeat(!on, seats)}
      onConfirm={async () => {
        await run(() => teamApi.setAttendance(!on));
        onClose();
        notify.success(
          on
            ? 'Você deixou de atender, e a sua vaga ficou livre.'
            : 'Pronto: você também atende. Complete a grade em Meu perfil.',
        );
        // O menu e o Meu perfil mudam com isso.
        void reload();
      }}
    />
  );
}

function Amount({
  label,
  value,
  highlighted,
}: {
  label: string;
  value: string;
  highlighted?: boolean;
}) {
  return (
    <p className="flex min-w-0 flex-col gap-0.5">
      <span className="text-xs text-label">{label}</span>
      <strong
        className={`font-heading text-xl font-semibold ${highlighted ? 'text-info-text' : ''}`}
      >
        {value}
      </strong>
    </p>
  );
}
