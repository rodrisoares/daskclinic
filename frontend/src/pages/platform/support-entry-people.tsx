import { useId, useState } from 'react';
import { DataTable } from '@/components/data-table/data-table';
import type { Column } from '@/components/data-table/columns';
import { CHECK } from '@/components/form/control-styles';
import { Icon } from '@/components/icon';
import { ChoiceCard } from '@/components/support/support-parts';
import { Notice } from '@/components/ui/notice';
import { Segmented } from '@/components/ui/segmented';
import { StatusTag } from '@/components/ui/status-tag';
import { UserAvatar } from '@/components/user-avatar';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { personRole } from '@/lib/platform/clinic-people';
import { photoUrl } from '@/lib/images/person-photo';
import { initialsOf, personColor } from '@/lib/session/person';
import type { EntryPerson } from '@/lib/support/entry-people';

const VIEWS = [
  { value: 'cards', label: 'Cartões' },
  { value: 'list', label: 'Lista' },
] as const;

interface PickerProps {
  clinicName: string;
  people: EntryPerson[];
  pickedId: string;
  onPick: (id: string) => void;
}

const Avatar = ({
  person: { id, name, member },
  className,
}: {
  person: EntryPerson;
  className: string;
}) => (
  <UserAvatar
    initials={initialsOf(name)}
    color={personColor(id)}
    photo={photoUrl(member?.photo)}
    className={className}
  />
);

function PeopleCards({ clinicName, people, pickedId, onPick }: PickerProps) {
  const name = useId();
  const allowed = people.filter(({ blockedBecause }) => !blockedBecause);
  const blocked = people.filter(({ blockedBecause }) => blockedBecause);
  return (
    <>
      <fieldset className="min-w-0">
        <legend className="sr-only">Pessoa: {clinicName}</legend>
        <div className="grid grid-cols-1 gap-2.5 @min-[520px]:grid-cols-2">
          {allowed.map((person) => (
            <ChoiceCard
              key={person.id}
              name={name}
              checked={person.id === pickedId}
              onChange={() => onPick(person.id)}
              className="gap-3 rounded-xl px-3.5 py-3 [&>input]:mt-2"
            >
              <Avatar person={person} className="size-[34px]" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm font-semibold wrap-anywhere">
                  {person.name}
                </span>
                <span className="text-[13px] text-label">
                  {personRole(person)}
                </span>
                <span className="text-xs text-subtle">
                  Último acesso: {person.lastAccess}
                </span>
              </span>
            </ChoiceCard>
          ))}
        </div>
      </fieldset>
      {blocked.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-[13px] font-semibold text-label">
            Não podem ser escolhidas
          </h3>
          <ul className="grid grid-cols-1 gap-2.5 @min-[520px]:grid-cols-2 @min-[640px]:grid-cols-3">
            {blocked.map((person) => (
              <li
                key={person.id}
                className="flex min-w-0 flex-col gap-[3px] rounded-xl border border-dashed border-button-secondary-border bg-surface-raised px-3 py-2.5 text-subtle"
              >
                <span className="flex items-start gap-1.5 text-sm font-medium wrap-anywhere text-label">
                  <Icon
                    name="lock"
                    size={14}
                    strokeWidth={2}
                    className="mt-[3px]"
                  />
                  <span className="min-w-0">{person.name}</span>
                </span>
                <span className="text-xs leading-[1.4]">
                  {person.blockedBecause}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function PeopleTable({ clinicName, people, pickedId, onPick }: PickerProps) {
  const id = useId();
  const columns: Column<EntryPerson>[] = [
    {
      id: 'choose',
      kind: 'choose',
      width: '76px',
      cell: (person) => (
        <input
          type="radio"
          id={`${id}-${person.id}`}
          name={id}
          checked={person.id === pickedId}
          disabled={person.blockedBecause !== ''}
          onChange={() => onPick(person.id)}
          aria-label={`Ver como ${person.name}`}
          className={CHECK}
        />
      ),
    },
    {
      id: 'person',
      header: 'Pessoa',
      cell: (person) => (
        <label
          htmlFor={`${id}-${person.id}`}
          className={`flex min-w-0 items-center gap-2.5 font-medium ${person.blockedBecause ? 'cursor-not-allowed text-subtle' : 'cursor-pointer'}`}
        >
          <Avatar person={person} className="size-[30px] text-[11px]" />
          <span className="min-w-0 wrap-anywhere">{person.name}</span>
        </label>
      ),
      sortValue: ({ name }) => name,
    },
    {
      id: 'role',
      header: 'Papel',
      width: '19%',
      cell: (person) => (
        <span className="text-[13px]">{personRole(person)}</span>
      ),
      sortValue: personRole,
    },
    {
      id: 'lastAccess',
      header: 'Último acesso',
      width: '20%',
      cell: ({ lastAccess }) => (
        <span className="text-[13px]">{lastAccess}</span>
      ),
      sortValue: ({ member }) => member?.lastAccessAt ?? null,
    },
    {
      id: 'allowed',
      header: 'Pode ver como?',
      width: '27%',
      cell: ({ blockedBecause }) => (
        <>
          <StatusTag tone={blockedBecause ? 'neutral' : 'success'}>
            {blockedBecause ? 'Não pode' : 'Pode'}
          </StatusTag>
          {blockedBecause && (
            <span className="mt-[3px] block text-xs leading-[1.35] text-subtle">
              {blockedBecause}
            </span>
          )}
        </>
      ),
      sortValue: ({ blockedBecause }) => (blockedBecause ? 1 : 0),
    },
  ];
  return (
    <DataTable
      caption={`Pessoas: ${clinicName}. Escolha uma para ver como ela.`}
      columns={columns}
      rows={people}
      rowKey={(person) => person.id}
      defaultSort={{ column: 'allowed', direction: 'asc' }}
      minWidth={560}
      empty={null}
    />
  );
}

/** O passo 1: como quem ver. No celular, só em cartões. */
export function PeoplePicker(props: PickerProps) {
  const [view, setView] = useState<'cards' | 'list'>('cards');
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const isEmpty = props.people.every(({ blockedBecause }) => blockedBecause);
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2.5">
        <div className="flex min-w-0 flex-1 basis-72 flex-col gap-1">
          <h2 className="font-heading text-[17px] leading-[1.3] font-semibold">
            Ver como quem?
          </h2>
          <p className="text-[13px] leading-[1.45] text-subtle">
            A clínica aparece igual ao que esta pessoa vê, com os mesmos menus e
            permissões.
          </p>
        </div>
        {isDesktop && (
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="text-[13px] font-medium">
              Ver em
            </span>
            <Segmented
              label="Ver as pessoas em"
              size="sm"
              options={VIEWS}
              value={view}
              onChange={setView}
            />
          </div>
        )}
      </div>
      {isEmpty && (
        <Notice tone="warning">
          Ninguém desta clínica pode ser escolhido agora.
        </Notice>
      )}
      {isDesktop && view === 'list' ? (
        <PeopleTable {...props} />
      ) : (
        <PeopleCards {...props} />
      )}
      <p className="flex items-start gap-1.5 text-xs leading-[1.4] text-subtle">
        <Icon name="lock" size={14} strokeWidth={2} className="mt-px" />
        <span>
          O acesso de suporte não pode ver como alguém desativado nem como
          alguém da equipe da plataforma, e não pode ser aberto dentro de outro
          acesso de suporte.
        </span>
      </p>
    </>
  );
}
