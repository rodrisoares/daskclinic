import { Link } from 'react-router';
import { DataTable } from '@/components/data-table/data-table';
import type { Column } from '@/components/data-table/columns';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/screen-state';
import { SectionCard } from '@/components/ui/section-card';
import { UserAvatar } from '@/components/user-avatar';
import { LEGAL_DOCUMENTS } from '@/lib/legal/legal-documents';
import type { LegalKind } from '@/lib/legal/legal-api';
import { activityText } from '@/lib/platform/clinic-texts';
import {
  clinicPeople,
  peopleSummary,
  personRole,
} from '@/lib/platform/clinic-people';
import type { ClinicPerson } from '@/lib/platform/clinic-people';
import type {
  ClinicDetail,
  ClinicLegal,
  ClinicMember,
} from '@/lib/platform/clinics-api';
import { DOCUMENTS_PATH } from '@/lib/platform/paths';
import { platformDate } from '@/lib/platform/platform-days';
import { seatsText } from '@/lib/plan/plan-prices';
import { photoUrl } from '@/lib/images/person-photo';
import { initialsOf, joinNames, personColor } from '@/lib/session/person';

export type MemberAction = 'email' | 'two-factor';

function lastAccessOf(person: ClinicPerson, now: number): string {
  const { member, invite, situation } = person;
  if (invite) {
    return situation === 'expired'
      ? `Convite venceu em ${platformDate(invite.expiresAt)}`
      : `Convite pendente até ${platformDate(invite.expiresAt)}`;
  }
  if (member && !member.isActive) {
    return member.deactivatedAt
      ? `Desativada em ${platformDate(member.deactivatedAt)}`
      : 'Desativada';
  }
  return member?.lastAccessAt
    ? activityText(member.lastAccessAt, now)
    : 'Ainda não entrou';
}

function PeopleTable({
  people,
  now,
  isSuperAdmin,
  onAction,
}: {
  people: ClinicPerson[];
  now: number;
  isSuperAdmin: boolean;
  onAction: (action: MemberAction, member: ClinicMember) => void;
}) {
  const columns: Column<ClinicPerson>[] = [
    {
      id: 'person',
      header: 'Pessoa',
      width: isSuperAdmin ? '34%' : '40%',
      cell: (person) => (
        <span className="flex items-center gap-2.5">
          <UserAvatar
            initials={initialsOf(person.name)}
            color={personColor(person.id)}
            photo={photoUrl(person.member?.photo)}
          />
          <span className="flex min-w-0 flex-col gap-px">
            <span className="font-semibold wrap-anywhere">{person.name}</span>
            {isSuperAdmin && (
              <span className="text-xs font-normal wrap-anywhere text-subtle">
                {person.email}
              </span>
            )}
            {isSuperAdmin && person.member?.pendingEmail && (
              <span className="text-xs font-normal wrap-anywhere text-warning-soft-text">
                E-mail novo aguardando confirmação: {person.member.pendingEmail}
              </span>
            )}
            <span className="text-xs font-normal text-subtle">
              {person.takesSeat ? 'Ocupa vaga' : 'Não ocupa vaga'}
            </span>
          </span>
        </span>
      ),
      sortValue: ({ name }) => name,
    },
    {
      id: 'role',
      header: 'Papel',
      width: '17%',
      cell: personRole,
      sortValue: personRole,
    },
    {
      id: 'two-factor',
      header: '2FA',
      width: '11%',
      cell: ({ member }) =>
        member?.isActive
          ? member.twoFactorEnabled
            ? 'Ligado'
            : 'Desligado'
          : '—',
      sortValue: ({ member }) =>
        member?.isActive ? Number(member.twoFactorEnabled) : null,
    },
    {
      id: 'last-access',
      header: 'Último acesso',
      width: '16%',
      cell: (person) => lastAccessOf(person, now),
      sortValue: ({ member }) =>
        member?.isActive ? member.lastAccessAt : null,
    },
  ];
  if (isSuperAdmin) {
    columns.push({
      id: 'actions',
      kind: 'actions',
      width: '22%',
      cell: ({ name, member }) =>
        member?.isActive ? (
          <span className="flex flex-wrap gap-2 max-md:[&>button]:h-11">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onAction('email', member)}
            >
              Trocar e-mail de acesso
              <span className="sr-only"> de {name}</span>
            </Button>
            {member.twoFactorEnabled && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onAction('two-factor', member)}
              >
                Desligar o 2FA
                <span className="sr-only"> de {name}</span>
              </Button>
            )}
          </span>
        ) : (
          <span className="text-[13px] text-subtle">
            — <span className="sr-only">Só para quem está ativo</span>
          </span>
        ),
    });
  }
  return (
    <DataTable
      caption="Donos e equipe"
      columns={columns}
      rows={people}
      rowKey={({ id }) => id}
      minWidth={640}
      empty={
        <EmptyState
          icon="team"
          tone="info"
          title="Ainda não há ninguém na equipe."
          description="A pessoa titular aparece aqui quando aceitar o convite."
        />
      }
    />
  );
}

interface AcceptanceRow {
  id: string;
  name: string;
  role: string;
  /** O dia do aceite de cada documento, ou por que ele falta. */
  accepted: Partial<Record<ClinicLegal['kind'], string | null>>;
  isInvite: boolean;
}

const ACCEPTED_BY_ALL: LegalKind[] = ['TERMS_OF_USE', 'PRIVACY_POLICY'];

function acceptanceRows(
  { invites }: ClinicDetail,
  documents: ClinicLegal[],
): AcceptanceRow[] {
  const rows = new Map<string, AcceptanceRow>();
  for (const { kind, people } of documents) {
    for (const person of people) {
      const row = rows.get(person.memberId) ?? {
        id: person.memberId,
        name: person.name,
        role: personRole(person),
        accepted: {},
        isInvite: false,
      };
      row.accepted[kind] = person.acceptedAt;
      rows.set(person.memberId, row);
    }
  }
  return [
    ...rows.values(),
    ...invites
      .filter(({ isExpired }) => !isExpired)
      .map((invite) => ({
        id: invite.id,
        name: invite.name,
        role: personRole({ ...invite, isHolder: false }),
        accepted: {},
        isInvite: true,
      })),
  ];
}

function Acceptances({
  clinic,
  isSuperAdmin,
}: {
  clinic: ClinicDetail;
  isSuperAdmin: boolean;
}) {
  const shared = clinic.legal.filter(({ kind }) =>
    ACCEPTED_BY_ALL.includes(kind as LegalKind),
  );
  const contract = clinic.legal.find(
    ({ kind }) => kind === 'DATA_PROCESSING_AGREEMENT',
  );
  const rows = acceptanceRows(clinic, shared);
  const columns: Column<AcceptanceRow>[] = [
    {
      id: 'person',
      header: 'Pessoa',
      width: '28%',
      cell: ({ name }) => <span className="font-semibold">{name}</span>,
      sortValue: ({ name }) => name,
    },
    {
      id: 'role',
      header: 'Papel',
      width: '20%',
      cell: ({ role }) => role,
      sortValue: ({ role }) => role,
    },
    ...shared.map(({ kind, version }): Column<AcceptanceRow> => ({
      id: kind,
      header: `${LEGAL_DOCUMENTS[kind as LegalKind].name} v${version}`,
      width: '26%',
      cell: ({ accepted, isInvite }) => {
        const at = accepted[kind];
        if (at) return `Aceitou em ${platformDate(at)}`;
        return isInvite ? (
          <span className="text-subtle">
            Convite pendente: aceita ao entrar
          </span>
        ) : (
          <span className="font-medium text-warning-soft-text">Falta</span>
        );
      },
      sortValue: ({ accepted }) => accepted[kind] ?? null,
    })),
  ];
  const signer = contract?.people.find(({ isHolder }) => isHolder);
  return (
    <SectionCard
      icon="document"
      title="Aceites dos documentos"
      subtitle={shared
        .map(({ kind, version, effectiveAt, people }) => {
          const done = people.filter(({ acceptedAt }) => acceptedAt).length;
          return `${LEGAL_DOCUMENTS[kind as LegalKind].name} v${version}, em vigor desde ${platformDate(effectiveAt)}: ${done} de ${people.length} ${people.length === 1 ? 'pessoa aceitou' : 'pessoas aceitaram'}.`;
        })
        .join(' ')}
    >
      <div className="-mx-4 border-y border-overlay-divider md:-mx-5">
        <DataTable
          caption="Aceites dos documentos"
          columns={columns}
          rows={rows}
          rowKey={({ id }) => id}
          minWidth={600}
          empty={
            <EmptyState
              icon="document"
              tone="info"
              title="Ainda não há aceites."
            />
          }
        />
      </div>
      <div className="flex flex-col gap-1.5 text-[13px] leading-[1.45] text-label">
        {contract && (
          <p>
            <strong className="font-semibold">
              {LEGAL_DOCUMENTS.DATA_PROCESSING_AGREEMENT.name} v
              {contract.version}:
            </strong>{' '}
            {signer?.acceptedAt
              ? `aceito por quem é titular, ${signer.name}, em ${platformDate(signer.acceptedAt)}.`
              : signer
                ? `falta o aceite de quem é titular, ${signer.name}.`
                : 'é aceito por quem for titular, em nome da clínica.'}
          </p>
        )}
        <p>
          O aceite é por pessoa: vale também nas outras clínicas dela. Convites
          vencidos e pessoas desativadas não entram.
        </p>
        {isSuperAdmin && (
          <Link
            to={DOCUMENTS_PATH}
            className="self-start text-sm font-medium text-link underline hover:no-underline"
          >
            Ver em Documentos
          </Link>
        )}
      </div>
    </SectionCard>
  );
}

/** A aba Equipe. Só o super admin vê os e-mails e tem as ações. */
export function TeamTab({
  clinic,
  now,
  isSuperAdmin,
  onAction,
}: {
  clinic: ClinicDetail;
  now: number;
  isSuperAdmin: boolean;
  onAction: (action: MemberAction, member: ClinicMember) => void;
}) {
  const people = clinicPeople(clinic);
  const attending = clinic.seatHolders.map(({ name }) => name);
  return (
    <>
      <SectionCard
        icon="team"
        title="Donos e equipe"
        subtitle={`${peopleSummary(people)} ${clinic.usedSeats} de ${seatsText(clinic.seats)} em uso${attending.length > 0 ? ` (${joinNames(attending)})` : ''}: ocupa vaga quem atende e o convite pendente de profissional.`}
      >
        <div className="-mx-4 border-y border-overlay-divider md:-mx-5">
          <PeopleTable {...{ people, now, isSuperAdmin, onAction }} />
        </div>
        <p className="text-[13px] leading-[1.45] text-subtle">
          O acesso de suporte só pode "ver como" quem está ativo: convites e
          pessoas desativadas ficam de fora.
        </p>
      </SectionCard>
      <Acceptances clinic={clinic} isSuperAdmin={isSuperAdmin} />
    </>
  );
}
