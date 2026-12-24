import { useState } from 'react';
import { Link } from 'react-router';
import { DataTable } from '@/components/data-table/data-table';
import type { Column } from '@/components/data-table/columns';
import { Icon } from '@/components/icon';
import { WriteButton } from '@/components/subscription/write-button';
import { buttonStyles } from '@/components/ui/button-styles';
import { Segmented } from '@/components/ui/segmented';
import {
  deactivatedText,
  inviteText,
  lastAccessText,
  roleText,
  shortDay,
  SITUATION_NAMES,
} from '@/lib/team/people';
import type { TeamPerson } from '@/lib/team/people';
import { actionsOf, lockOf } from '@/lib/team/person-actions';
import type { TwoFactorRequirement } from '@/lib/team/team-api';
import { lacksRequired } from '@/lib/team/two-factor-rules';
import { cn } from '@/lib/utils';
import { SECRETS_CLOSED_TEXT } from '@/lib/support/support-texts';
import { useIsSupport } from '@/lib/support/use-support';
import { MY_DATA_PATH } from './my-data-path';
import {
  PersonAvatar,
  PersonEmail,
  PersonName,
  SituationTag,
} from './person-view';
import type { TeamListProps } from './team-cards';

type Filter = 'all' | 'active' | 'invites' | 'disabled';

const FILTERS: Record<
  Filter,
  { label: string; has: (p: TeamPerson) => boolean }
> = {
  all: { label: 'Todas', has: () => true },
  active: { label: 'Ativas', has: ({ situation }) => situation === 'active' },
  invites: { label: 'Convites', has: ({ invite }) => invite !== null },
  disabled: {
    label: 'Desativadas',
    has: ({ situation }) => situation === 'disabled',
  },
};

const twoFactorText = (
  person: TeamPerson,
  requirements: TwoFactorRequirement[],
) =>
  person.situation !== 'active' || !person.member
    ? '—'
    : person.member.twoFactorEnabled
      ? 'Ligado'
      : lacksRequired(person, requirements)
        ? 'Desligado · exigido'
        : 'Desligado';

/** A linha menor embaixo da situação. */
function situationDetail(person: TeamPerson, timeZone: string): string {
  const { situation, member, invite, takesSeat } = person;
  if (invite) {
    const { newInviteRequestedAt: asked } = invite;
    return `${inviteText(invite, timeZone)}${asked ? ` · pediu um convite novo em ${shortDay(asked, timeZone)}` : ''}`;
  }
  if (situation === 'disabled' && member) {
    return deactivatedText(member, timeZone);
  }
  return takesSeat ? 'Com agenda' : '';
}

/** A equipe em tabela, com o filtro por situação. */
export function TeamTable({
  people,
  viewer,
  now,
  timeZone,
  running,
  requirements,
  onAction,
}: TeamListProps) {
  const isSupport = useIsSupport();
  const [filter, setFilter] = useState<Filter>('all');
  const rows = people.filter(FILTERS[filter].has);
  const link = buttonStyles({ variant: 'link', size: 'sm' });

  const columns: Column<TeamPerson>[] = [
    {
      id: 'person',
      header: 'Pessoa',
      width: '31%',
      cell: (person) => (
        <span className="flex items-center gap-2.5">
          <PersonAvatar person={person} />
          <span className="flex min-w-0 flex-col gap-px">
            <span className="font-semibold wrap-anywhere">
              <PersonName person={person} />
            </span>
            <PersonEmail person={person} className="text-xs font-normal" />
            <span className="text-xs font-normal text-subtle">
              Último acesso:{' '}
              {person.situation === 'active' && person.member
                ? lastAccessText(person.member, now, timeZone)
                : person.situation === 'disabled'
                  ? '—'
                  : 'ainda não entrou'}
            </span>
          </span>
        </span>
      ),
      sortValue: ({ name }) => name,
    },
    {
      id: 'role',
      header: 'Papel',
      width: '13%',
      cell: (person) => (
        <>
          <span className="font-medium">{roleText(person)}</span>
          {person.role === 'OWNER' && person.alsoAttends && (
            <span className="block text-xs text-subtle">também atende</span>
          )}
        </>
      ),
      sortValue: roleText,
    },
    {
      id: 'situation',
      header: 'Situação',
      width: '20%',
      cell: (person) => {
        const detail = situationDetail(person, timeZone);
        return (
          <>
            <SituationTag situation={person.situation} />
            {detail && (
              <span className="mt-[3px] block text-xs leading-[1.35] text-subtle">
                {detail}
              </span>
            )}
          </>
        );
      },
      sortValue: ({ situation }) => SITUATION_NAMES[situation],
    },
    {
      id: 'seat',
      header: 'Vaga',
      cell: ({ takesSeat }) => (takesSeat ? 'Sim' : '—'),
      sortValue: ({ takesSeat }) => (takesSeat ? 'Sim' : '—'),
    },
    {
      id: 'two-factor',
      header: '2FA',
      cell: (person) => (
        <span
          className={cn(
            'font-medium',
            person.situation === 'active' && person.member?.twoFactorEnabled
              ? 'text-success-text'
              : lacksRequired(person, requirements)
                ? 'text-tag-warning-text'
                : 'text-label',
          )}
        >
          {twoFactorText(person, requirements)}
        </span>
      ),
      sortValue: (person) => twoFactorText(person, requirements),
    },
    {
      id: 'actions',
      kind: 'actions',
      width: '26%',
      cell: (person) => {
        const lock = lockOf(person, viewer);
        return (
          <>
            {actionsOf(person, viewer)
              .filter(({ disabled, soon }) => !disabled || soon)
              .map(({ id, label, tone, disabled, soon, touchesSecrets }) =>
                id === 'edit-me' && !isSupport ? (
                  <Link key={id} to={MY_DATA_PATH} className={link}>
                    {label}
                  </Link>
                ) : (
                  <WriteButton
                    key={id}
                    closedInSupport={touchesSecrets || id === 'edit-me'}
                    closedText={
                      touchesSecrets ? SECRETS_CLOSED_TEXT : undefined
                    }
                    variant="link"
                    size="sm"
                    className={
                      tone === 'danger' ? 'text-error-text' : undefined
                    }
                    disabled={disabled}
                    loading={running === `${id}:${person.id}`}
                    onClick={() => onAction(id, person)}
                  >
                    {label}
                    {soon && ' (em breve)'}
                    <span className="sr-only"> ({person.name})</span>
                  </WriteButton>
                ),
              )}
            {lock && (
              <span className="flex items-center gap-1 text-left text-xs text-subtle">
                <Icon name="lock" size={13} strokeWidth={2} />
                {lock.short}
              </span>
            )}
          </>
        );
      },
    },
  ];

  return (
    <section aria-label="Equipe" className="flex min-w-0 flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
        <h2 className="font-heading text-[17px] leading-[1.3] font-semibold">
          Equipe
        </h2>
        <Segmented
          label="Filtrar por situação"
          size="sm"
          className="max-md:w-full max-md:overflow-x-auto"
          options={(Object.keys(FILTERS) as Filter[]).map((value) => ({
            value,
            label: `${FILTERS[value].label} (${people.filter(FILTERS[value].has).length})`,
          }))}
          value={filter}
          onChange={setFilter}
        />
        <span role="status" className="text-[13px] text-subtle">
          {rows.length === 1
            ? '1 pessoa na lista'
            : `${rows.length} pessoas na lista`}
        </span>
      </div>
      <div className="overflow-hidden rounded-xl border border-surface-border bg-surface">
        <DataTable
          caption="Usuários da clínica"
          columns={columns}
          rows={rows}
          rowKey={({ id }) => id}
          minWidth={900}
          empty={
            <p className="p-5 text-center text-sm text-subtle">
              Ninguém nessa situação.
            </p>
          }
        />
      </div>
    </section>
  );
}
