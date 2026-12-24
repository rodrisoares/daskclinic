import { useId } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import {
  WriteButton,
  WriteSwitch,
} from '@/components/subscription/write-button';
import { buttonStyles } from '@/components/ui/button-styles';
import { StatusTag } from '@/components/ui/status-tag';
import {
  deactivatedText,
  inviteText,
  lastAccessText,
  shortDay,
} from '@/lib/team/people';
import type { TeamPerson } from '@/lib/team/people';
import { actionsOf, lockOf } from '@/lib/team/person-actions';
import type {
  PersonAction,
  PersonActionId,
  TeamViewer,
} from '@/lib/team/person-actions';
import type { TwoFactorRequirement } from '@/lib/team/team-api';
import { lacksRequired, requirementOf } from '@/lib/team/two-factor-rules';
import { SECRETS_CLOSED_TEXT } from '@/lib/support/support-texts';
import { useIsSupport } from '@/lib/support/use-support';
import { MY_DATA_PATH } from './my-data-path';
import {
  PersonAvatar,
  PersonEmail,
  PersonName,
  RoleTag,
  SituationTag,
} from './person-view';

export interface TeamListProps {
  people: TeamPerson[];
  viewer: TeamViewer;
  now: number;
  timeZone: string;
  /** A ação em andamento, como "resend:id". */
  running: string | null;
  requirements: TwoFactorRequirement[];
  onAction: (action: PersonActionId, person: TeamPerson) => void;
}

const GROUPS = [
  {
    title: 'Donos',
    detail: 'Veem tudo. Só quem é titular mexe em outros donos.',
    has: ({ role }: TeamPerson) => role === 'OWNER',
  },
  {
    title: 'Profissionais',
    detail: 'Têm agenda e ocupam uma vaga cada.',
    has: ({ role }: TeamPerson) => role === 'PROFESSIONAL',
  },
  {
    title: 'Recepção',
    detail: 'Agenda, pacientes e caixa. Não ocupam vaga.',
    has: ({ role }: TeamPerson) => role === 'RECEPTION',
  },
];

/** As linhas de dados do cartão. */
function factsOf(
  person: TeamPerson,
  now: number,
  timeZone: string,
  requirements: TwoFactorRequirement[],
): [string, string][] {
  const { member, invite, situation, role } = person;
  const required = requirementOf(requirements, role) !== undefined;
  if (invite) {
    const { newInviteRequestedAt: asked } = invite;
    return [
      ['Convite', inviteText(invite, timeZone)],
      ...(asked
        ? ([
            ['Pedido', `Pediu um convite novo em ${shortDay(asked, timeZone)}`],
          ] as [string, string][])
        : []),
    ];
  }
  if (!member) return [];
  return situation === 'disabled'
    ? [
        ['2FA', '—'],
        ['Situação', deactivatedText(member, timeZone)],
      ]
    : [
        [
          '2FA',
          member.twoFactorEnabled
            ? `Ligado${required ? ' · exigido' : ''}`
            : `Desligado${required ? ' · configura no próximo login' : ''}`,
        ],
        ['Último acesso', lastAccessText(member, now, timeZone)],
      ];
}

function CardAction({
  action,
  person,
  running,
  onAction,
}: { action: PersonAction; person: TeamPerson } & Pick<
  TeamListProps,
  'running' | 'onAction'
>) {
  const { id, label, tone, disabled, soon, touchesSecrets } = action;
  const isSupport = useIsSupport();
  // No acesso de suporte, o Meu perfil da pessoa vista fica fechado.
  if (id === 'edit-me' && !isSupport) {
    return (
      <Link
        to={MY_DATA_PATH}
        className={buttonStyles({ variant: 'secondary', size: 'sm' })}
      >
        {label}
      </Link>
    );
  }
  return (
    <WriteButton
      closedInSupport={touchesSecrets || id === 'edit-me'}
      closedText={touchesSecrets ? SECRETS_CLOSED_TEXT : undefined}
      variant={tone === 'primary' ? 'primary' : 'secondary'}
      size="sm"
      className={tone === 'danger' ? 'text-error-text' : undefined}
      disabled={disabled}
      loading={running === `${id}:${person.id}`}
      onClick={() => onAction(id, person)}
    >
      {label}
      {soon && (
        <StatusTag className="px-1.5 py-0 text-[11px]">Em breve</StatusTag>
      )}
      <span className="sr-only"> ({person.name})</span>
    </WriteButton>
  );
}

function PersonCard({
  person,
  onAttendance,
  ...props
}: { person: TeamPerson; onAttendance: () => void } & Omit<
  TeamListProps,
  'people'
>) {
  const id = useId();
  const { viewer, now, timeZone, running, requirements, onAction } = props;
  const { situation, takesSeat, invite, member } = person;
  const isMe = member?.isMe ?? false;
  const lock = lockOf(person, viewer);
  return (
    <article
      aria-labelledby={id}
      className={`flex min-w-0 flex-1 flex-col gap-2.5 rounded-[14px] border px-4 py-3.5 ${isMe ? 'border-info-soft-border' : 'border-surface-border'} ${situation === 'disabled' ? 'bg-surface-raised' : 'bg-surface'}`}
    >
      <div className="flex items-start gap-3">
        <PersonAvatar person={person} className="size-10 text-sm" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 id={id} className="text-[15px] font-semibold wrap-anywhere">
            <PersonName person={person} />
          </h3>
          <PersonEmail person={person} className="text-[13px]" />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <RoleTag person={person} />
        <SituationTag situation={situation}>
          {situation === 'pending' && takesSeat && invite
            ? ` · ocupa vaga até ${shortDay(invite.expiresAt, timeZone)}`
            : undefined}
        </SituationTag>
        {situation === 'active' && takesSeat && (
          <>
            <StatusTag className="bg-notice-lilas-bg text-notice-lilas-text">
              Com agenda
            </StatusTag>
            <StatusTag className="border border-info-soft-border bg-surface px-2 py-0.5 text-info-text">
              Ocupa vaga
            </StatusTag>
          </>
        )}
        {lacksRequired(person, requirements) && (
          <StatusTag tone="warning">2FA exigido</StatusTag>
        )}
      </div>
      <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-2.5 gap-y-1 text-[13px] leading-[1.4]">
        {factsOf(person, now, timeZone, requirements).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-subtle">{label}</dt>
            <dd className="wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      {isMe && situation === 'active' && (
        <div className="flex items-start gap-2.5 rounded-lg border border-info-soft-border bg-info-soft px-3 py-2.5">
          <WriteSwitch
            closedInSupport
            on={person.alsoAttends}
            aria-label="Eu também atendo"
            onClick={onAttendance}
          />
          <p className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">Eu também atendo</span>
            <span className="text-xs leading-[1.4] text-label">
              {person.alsoAttends
                ? 'Você tem agenda e ocupa vaga. Perfil, grade e serviços em Configurações › Profissionais.'
                : 'Ligue para ganhar agenda, grade e serviços. Você passa a ocupar uma vaga; veja o custo antes.'}
            </span>
          </p>
        </div>
      )}
      <div className="mt-auto flex flex-wrap gap-2 max-md:[&>a]:h-11 max-md:[&>button]:h-11">
        {actionsOf(person, viewer).map((action) => (
          <CardAction
            key={action.id}
            {...{ action, person, running, onAction }}
          />
        ))}
      </div>
      {lock && (
        <p className="flex items-start gap-1.5 text-xs leading-[1.4] text-subtle">
          <Icon name="lock" size={14} strokeWidth={2} className="mt-px" />
          {lock.full}
        </p>
      )}
    </article>
  );
}

/** A equipe em cartões, por papel, com os desativados no fim. */
export function TeamCards({
  people,
  onAttendance,
  ...props
}: TeamListProps & { onAttendance: () => void }) {
  const id = useId();
  const present = people.filter(({ situation }) => situation !== 'disabled');
  const groups = [
    ...GROUPS.map(({ title, detail, has }) => ({
      title,
      detail,
      people: present.filter(has),
    })),
    {
      title: 'Desativados',
      detail: 'Sem acesso. O histórico continua mostrando quem fez cada coisa.',
      people: people.filter(({ situation }) => situation === 'disabled'),
    },
  ].filter((group) => group.people.length > 0);

  return groups.map(({ title, detail, people: inGroup }) => (
    <section
      key={title}
      aria-labelledby={`${id}-${title}`}
      className="flex flex-col gap-2.5"
    >
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
        <h2
          id={`${id}-${title}`}
          className="font-heading text-[17px] leading-[1.3] font-semibold"
        >
          {title}
        </h2>
        <span className="text-[13px] text-subtle">{detail}</span>
      </div>
      <ul className="grid grid-cols-1 gap-3 @min-[640px]:grid-cols-2 @min-[960px]:grid-cols-3">
        {inGroup.map((person) => (
          <li key={person.id} className="flex min-w-0">
            <PersonCard
              person={person}
              onAttendance={onAttendance}
              {...props}
            />
          </li>
        ))}
      </ul>
    </section>
  ));
}
