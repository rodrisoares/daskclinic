import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import { LoadFailure } from '@/components/ui/load-failure';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { SectionCard } from '@/components/ui/section-card';
import { StatusTag } from '@/components/ui/status-tag';
import { UserAvatar } from '@/components/user-avatar';
import { personRole } from '@/lib/platform/clinic-people';
import {
  clockTime,
  PLATFORM_TIME_ZONE,
} from '@/lib/notifications/notification-times';
import type { ClinicDetail } from '@/lib/platform/clinics-api';
import { usePerson } from '@/lib/session/session';
import { photoUrl } from '@/lib/images/person-photo';
import { initialsOf, personColor } from '@/lib/session/person';
import { activeOwners } from '@/lib/support/entry-people';
import type { EntryPerson } from '@/lib/support/entry-people';
import type { OngoingAccess } from '@/lib/support/support-api';
import {
  leftText,
  minutesLeft,
  viewedText,
  withPeriod,
} from '@/lib/support/support-texts';
import { useOngoingAccesses } from '@/lib/support/use-support';
import { AccessHistory } from './access-history';

const TOTAL_MINUTES = 15;

function OngoingItem({ access }: { access: OngoingAccess }) {
  const { staffName, clinicName, viewed, isUnlocked, reason } = access;
  const { startedAt, secondsLeft } = access;
  const left = minutesLeft(secondsLeft);
  const used = Math.min(TOTAL_MINUTES, Math.max(0, TOTAL_MINUTES - left));
  const since = clockTime(startedAt, PLATFORM_TIME_ZONE).slice(11, 16);
  return (
    <li className="flex flex-col gap-1.5 rounded-xl border border-surface-border bg-surface px-3.5 py-3">
      <span className="flex items-start justify-between gap-2">
        <strong className="min-w-0 text-sm font-semibold wrap-anywhere">
          {staffName} · {clinicName}
        </strong>
        <StatusTag className="bg-notice-lilas-bg whitespace-nowrap text-notice-lilas-text">
          {secondsLeft > 0 ? leftText(secondsLeft) : 'Tempo esgotado'}
        </StatusTag>
      </span>
      <span className="text-[13px] leading-[1.45] wrap-anywhere text-label">
        Vendo como {viewedText(viewed)} desde {since},{' '}
        {isUnlocked ? 'com alterações liberadas' : 'só leitura'} · {reason}
      </span>
      <span
        role="img"
        aria-label={`${used} de ${TOTAL_MINUTES} minutos usados`}
        className="block h-1.5 overflow-hidden rounded-[3px] bg-skeleton"
      >
        <span
          className="block h-full rounded-[3px] bg-support-dot"
          style={{ width: `${(used / TOTAL_MINUTES) * 100}%` }}
        />
      </span>
    </li>
  );
}

function OngoingCard() {
  const query = useOngoingAccesses();
  const { data } = query;
  let content: ReactNode;
  if (!data) {
    content = query.isError ? (
      <LoadFailure query={query} />
    ) : (
      <>
        <LoadingLabel />
        <Skeleton className="h-5 w-3/5" />
      </>
    );
  } else if (data.length === 0) {
    content = (
      <p className="text-sm leading-5 text-subtle">
        Nenhum acesso em andamento.
      </p>
    );
  } else {
    content = (
      <ul className="flex flex-col gap-2">
        {data.map((access) => (
          <OngoingItem key={access.id} access={access} />
        ))}
      </ul>
    );
  }
  return (
    <SectionCard
      icon="clock"
      title="Em andamento agora"
      subtitle="Em toda a plataforma."
      className="border-support-soft-border bg-support-card"
    >
      {content}
    </SectionCard>
  );
}

/** Como no aviso, que não diz se a pessoa também atende. */
const viewed = ({ name, role, isHolder }: EntryPerson) => ({
  ...{ name, role, isHolder },
});

function NoticePreview({
  clinic,
  person,
  reason,
}: {
  clinic: ClinicDetail;
  person: EntryPerson | undefined;
  reason: string;
}) {
  const { name } = usePerson();
  const owners = activeOwners(clinic);
  const people = [
    ...owners.map((owner) => ({
      ...owner,
      why:
        personRole({ role: owner.role, isHolder: owner.isHolder }) +
        (owner.id === person?.id ? ' e pessoa vista' : ''),
    })),
    ...(person && person.role !== 'OWNER'
      ? [
          {
            ...{ id: person.id, name: person.name },
            photo: person.member?.photo ?? null,
            why: 'Pessoa vista',
          },
        ]
      : []),
  ];
  return (
    <SectionCard
      title="Aviso que vai no sino"
      subtitle="Ao começar e ao terminar, com o motivo."
      className="gap-2.5 md:gap-2.5"
    >
      <div className="flex gap-2.5 rounded-xl border border-surface-border bg-surface px-3 py-2.5">
        <span className="flex size-8 flex-none items-center justify-center rounded-[9px] bg-notice-lilas-bg text-notice-lilas-text">
          <Icon name="shield" size={16} strokeWidth={2} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5 text-[13px] leading-[1.4] wrap-anywhere">
          <strong className="text-sm font-semibold">
            Acesso de suporte iniciado
          </strong>
          <span>
            {name}, do suporte da DaskClinic, entrou vendo como{' '}
            {person ? viewedText(viewed(person)) : '...'}. Motivo:{' '}
            {withPeriod(reason.trim() || 'o que você escrever no passo 2')}
          </span>
          <span className="text-xs text-subtle">Agora</span>
        </div>
      </div>
      <h3 className="text-[13px] font-semibold text-label">Quem recebe</h3>
      <ul className="flex flex-col gap-1.5">
        {people.map(({ id, name: who, photo, why }) => (
          <li key={id} className="flex items-center gap-2 text-[13px]">
            <UserAvatar
              initials={initialsOf(who)}
              color={personColor(id)}
              photo={photoUrl(photo)}
              className="size-[26px] text-[11px]"
            />
            <span className="flex min-w-0 flex-1 flex-col wrap-anywhere">
              {who}
              <span className="text-xs text-subtle">{why}</span>
            </span>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

const ALWAYS_CLOSED = [
  'Ficha, fotos e termos aparecem como "conteúdo clínico oculto no acesso de suporte".',
  'Senha, 2FA, exportação e anonimização ficam sempre fechadas.',
  'Liberar alterações pede a senha de novo e vale 5 minutos.',
];

/** O que acontece ao entrar, e os acessos de agora e de antes. */
export function SupportEntryAside({
  clinic,
  person,
  reason,
  now,
}: {
  clinic: ClinicDetail;
  person: EntryPerson | undefined;
  reason: string;
  now: number;
}) {
  return (
    <aside
      aria-label="Acessos de suporte"
      className="flex min-w-0 flex-col gap-4"
    >
      <OngoingCard />
      <NoticePreview {...{ clinic, person, reason }} />
      <SectionCard
        icon="lock"
        title="O que fica fechado"
        subtitle="Mesmo com as alterações liberadas."
      >
        <ul className="flex list-disc flex-col gap-1.5 pl-[18px] text-[13px] leading-[1.45]">
          {ALWAYS_CLOSED.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      </SectionCard>
      <SectionCard
        icon="list"
        title="Acessos nesta clínica"
        subtitle="Ficam na auditoria da clínica e na da plataforma."
      >
        <AccessHistory short clinicId={clinic.id} now={now} />
      </SectionCard>
    </aside>
  );
}
