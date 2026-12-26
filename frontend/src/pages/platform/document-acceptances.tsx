import { LoadFailure } from '@/components/ui/load-failure';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { DataTable } from '@/components/data-table/data-table';
import type { Column } from '@/components/data-table/columns';
import { Button } from '@/components/ui/button';
import { FilterPills } from '@/components/ui/filter-pills';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/screen-state';
import { SectionCard } from '@/components/ui/section-card';
import { Segmented } from '@/components/ui/segmented';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { StatusTag } from '@/components/ui/status-tag';
import { UserAvatar } from '@/components/user-avatar';
import { useNow } from '@/hooks/use-now';
import {
  momentText,
  PLATFORM_TIME_ZONE,
} from '@/lib/notifications/notification-times';
import { personRole } from '@/lib/platform/clinic-people';
import { activityText } from '@/lib/platform/clinic-texts';
import {
  acceptancePeople,
  clinics as clinicsText,
  currentOf,
  DOCUMENT_TEXTS,
  missingText,
  people as peopleText,
  percent,
  PROGRESS,
  progressOf,
} from '@/lib/platform/document-texts';
import type {
  AcceptanceRow,
  ClinicProgress,
} from '@/lib/platform/document-texts';
import type {
  AcceptanceClinic,
  DocumentView,
} from '@/lib/platform/documents-api';
import { useAcceptances } from '@/lib/platform/use-platform';
import type { ListView } from '@/lib/session/session-api';
import { initialsOf, personColor } from '@/lib/session/person';
import { cn } from '@/lib/utils';
import { LIST_VIEWS } from '@/lib/platform/clinics-filters';
import { ClinicSituationTag } from './platform-parts';
import { useDialog } from '@/hooks/use-dialog';

const STEP = 20;
const CARD =
  'flex min-w-0 flex-col gap-3 rounded-xl border border-surface-border bg-surface-raised px-4 py-3.5 dark:[--button-secondary:var(--surface-raised-2)]';

type ClinicFilter = 'ANY' | ClinicProgress;
type PersonFilter = 'ANY' | 'ACCEPTED' | 'MISSING';

function AcceptedTag({ at, now }: { at: string | null; now: number }) {
  return at ? (
    <StatusTag tone="success">
      Aceitou {momentText(at, now, PLATFORM_TIME_ZONE).toLowerCase()}
    </StatusTag>
  ) : (
    <StatusTag tone="warning">Falta</StatusTag>
  );
}

/** Quantas aceitaram, com a barra. */
function Progress({ clinic }: { clinic: AcceptanceClinic }) {
  const { accepted, total } = clinic;
  const progress = progressOf(clinic);
  return (
    <span className="flex min-w-[110px] flex-col gap-1">
      <span className="text-[13px]">
        {accepted} de {total}
        <span className="sr-only"> aceitaram</span>
      </span>
      <span
        aria-hidden="true"
        className="h-1.5 overflow-hidden rounded-full bg-tag-neutral-bg"
      >
        <span
          className={cn(
            'block h-full rounded-full',
            progress === 'ALL' ? 'bg-success' : 'bg-warning',
          )}
          style={{ width: `${percent(accepted, total)}%` }}
        />
      </span>
    </span>
  );
}

/** As pessoas de uma clínica, com o aceite de cada uma. */
function ClinicPeopleDialog({
  open,
  onClose,
  clinic,
  view,
}: {
  open: boolean;
  onClose: () => void;
  clinic: AcceptanceClinic;
  view: DocumentView;
}) {
  const now = useNow();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${clinic.name} · ${DOCUMENT_TEXTS[view.kind].name} v${currentOf(view)?.version ?? ''}`}
      subtitle={`${clinic.accepted} de ${peopleText(clinic.total)} aceitaram. ${missingText(clinic)}`}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      <ul className="flex flex-col">
        {clinic.people.map((person) => (
          <li
            key={person.userId}
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-overlay-divider py-2.5 text-sm last:border-b-0"
          >
            <span className="flex min-w-0 flex-1 basis-52 flex-col gap-0.5 wrap-anywhere">
              <strong className="font-semibold">{person.name}</strong>
              <span className="text-[13px] text-subtle">
                {personRole(person)} · Último acesso:{' '}
                {activityText(person.lastAccessAt, now).toLowerCase()}
              </span>
            </span>
            <AcceptedTag at={person.acceptedAt} now={now} />
          </li>
        ))}
      </ul>
      {view.kind !== 'DATA_PROCESSING_AGREEMENT' && (
        <p className="text-[13px] leading-[1.45] text-subtle">
          Quem falta vê "Os termos mudaram" no próximo acesso. O aceite é por
          pessoa: vale em todas as clínicas dela.
        </p>
      )}
    </Modal>
  );
}

const seeLabel = (clinic: AcceptanceClinic) =>
  progressOf(clinic) === 'ALL' ? 'Ver quem aceitou' : 'Ver quem falta';

/** A lista vem inteira da API e aparece em partes. */
function useParts<Item>(items: Item[], one: string, many: string) {
  const [limit, setLimit] = useState(STEP);
  const shown = items.slice(0, limit);
  return {
    shown,
    count: `Mostrando ${shown.length} de ${items.length} ${items.length === 1 ? one : many}.`,
    restart: () => setLimit(STEP),
    more: shown.length < items.length && (
      <Button
        variant="secondary"
        className="self-center max-md:h-12 max-md:w-full"
        onClick={() => setLimit(limit + STEP)}
      >
        Carregar mais {many}
      </Button>
    ),
  };
}

function ListBar({
  count,
  view,
  onView,
}: {
  count: string;
  view: ListView;
  onView: (view: ListView) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <p
        role="status"
        className="min-h-5 flex-1 text-sm font-medium max-md:basis-full"
      >
        {count}
      </p>
      <span aria-hidden="true" className="text-sm font-medium">
        Ver em
      </span>
      <Segmented
        label="Ver os aceites em"
        options={LIST_VIEWS}
        value={view}
        onChange={onView}
      />
    </div>
  );
}

const NOTHING = (
  <EmptyState icon="search" tone="info" title="Ninguém com esse filtro." />
);

const tableFrame = (table: ReactNode) => (
  <div className="overflow-hidden rounded-xl border border-surface-border bg-surface">
    {table}
  </div>
);

interface ListsProps {
  list: AcceptanceClinic[];
  documentView: DocumentView;
  view: ListView;
  onView: (view: ListView) => void;
}

function ByClinic({ list, documentView, view, onView }: ListsProps) {
  const [filter, setFilter] = useState<ClinicFilter>('ANY');
  const dialog = useDialog<AcceptanceClinic>();
  const count = (progress: ClinicProgress) =>
    list.filter((clinic) => progressOf(clinic) === progress).length;
  const parts = useParts(
    list.filter((clinic) => filter === 'ANY' || progressOf(clinic) === filter),
    'clínica',
    'clínicas',
  );
  const see = (clinic: AcceptanceClinic, small: boolean) => (
    <Button
      variant="secondary"
      size={small ? 'sm' : 'md'}
      className={small ? undefined : 'mt-auto self-start max-md:h-11'}
      onClick={() => dialog.show(clinic)}
    >
      {seeLabel(clinic)}
      <span className="sr-only"> em {clinic.name}</span>
    </Button>
  );
  const columns: Column<AcceptanceClinic>[] = [
    {
      id: 'name',
      header: 'Clínica',
      width: '24%',
      cell: ({ name, situation }) => (
        <span className="flex flex-col items-start gap-1 max-md:items-end">
          <strong className="font-semibold wrap-anywhere">{name}</strong>
          <ClinicSituationTag situation={situation} />
        </span>
      ),
      sortValue: ({ name }) => name,
    },
    {
      id: 'holder',
      header: 'Titular',
      cell: ({ holderName }) => holderName ?? 'Sem titular',
      sortValue: ({ holderName }) => holderName,
    },
    {
      id: 'accepted',
      header: 'Aceitaram',
      cell: (clinic) => <Progress clinic={clinic} />,
      sortValue: ({ accepted }) => accepted,
    },
    {
      id: 'missing',
      header: 'Quem falta',
      cell: missingText,
      sortValue: ({ accepted, total }) => total - accepted,
    },
    {
      id: 'progress',
      header: 'Situação',
      cell: (clinic) => {
        const { label, tone } = PROGRESS[progressOf(clinic)];
        return <StatusTag tone={tone}>{label}</StatusTag>;
      },
      sortValue: (clinic) => PROGRESS[progressOf(clinic)].label,
    },
    { id: 'see', kind: 'actions', cell: (clinic) => see(clinic, true) },
  ];
  return (
    <>
      <FilterPills
        label="Filtrar as clínicas"
        options={[
          { value: 'ANY', label: 'Todas', count: list.length },
          ...(['ALL', 'PARTIAL', 'NONE'] as const).map((value) => ({
            value,
            label: PROGRESS[value].label,
            count: count(value),
          })),
        ]}
        value={filter}
        onChange={(next) => {
          setFilter(next);
          parts.restart();
        }}
      />
      <ListBar count={parts.count} {...{ view, onView }} />
      {view === 'TABLE' ? (
        tableFrame(
          <DataTable
            caption="Aceites por clínica"
            columns={columns}
            rows={parts.shown}
            rowKey={({ id }) => id}
            minWidth={860}
            empty={NOTHING}
          />,
        )
      ) : parts.shown.length === 0 ? (
        NOTHING
      ) : (
        <ul className="grid grid-cols-1 gap-3 @min-[640px]:grid-cols-2 @min-[960px]:grid-cols-3">
          {parts.shown.map((clinic) => {
            const { label, tone } = PROGRESS[progressOf(clinic)];
            return (
              <li key={clinic.id} className={CARD}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span className="flex min-w-0 flex-1 basis-36 flex-col gap-0.5 wrap-anywhere">
                    <strong className="font-semibold">{clinic.name}</strong>
                    <span className="text-[13px] text-subtle">
                      {clinic.holderName
                        ? `${clinic.holderName} · titular`
                        : 'Sem titular'}
                    </span>
                  </span>
                  <ClinicSituationTag situation={clinic.situation} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Progress clinic={clinic} />
                  <StatusTag tone={tone}>{label}</StatusTag>
                </div>
                <p className="text-[13px] leading-[1.45] wrap-anywhere">
                  {missingText(clinic)}
                </p>
                {see(clinic, false)}
              </li>
            );
          })}
        </ul>
      )}
      {parts.more}
      {dialog.target && (
        <ClinicPeopleDialog
          key={dialog.round}
          {...dialog.props}
          clinic={dialog.target}
          view={documentView}
        />
      )}
    </>
  );
}

function ByPerson({ list, view, onView }: ListsProps) {
  const now = useNow();
  const [filter, setFilter] = useState<PersonFilter>('ANY');
  const all = acceptancePeople(list);
  const accepted = all.filter(({ acceptedAt }) => acceptedAt).length;
  const parts = useParts(
    all.filter(
      ({ acceptedAt }) =>
        filter === 'ANY' || (acceptedAt !== null) === (filter === 'ACCEPTED'),
    ),
    'pessoa',
    'pessoas',
  );
  const date = (at: string | null) => (at ? new Date(at) : null);
  const columns: Column<AcceptanceRow>[] = [
    {
      id: 'name',
      header: 'Pessoa',
      cell: ({ name }) => (
        <strong className="font-semibold wrap-anywhere">{name}</strong>
      ),
      sortValue: ({ name }) => name,
    },
    {
      id: 'clinics',
      header: 'Clínicas',
      cell: ({ clinics }) => clinics,
      sortValue: ({ clinics }) => clinics,
    },
    {
      id: 'role',
      header: 'Papel',
      cell: ({ role }) => role,
      sortValue: ({ role }) => role,
    },
    {
      id: 'acceptedAt',
      header: 'Aceite',
      cell: ({ acceptedAt }) => <AcceptedTag at={acceptedAt} now={now} />,
      sortValue: ({ acceptedAt }) => date(acceptedAt),
    },
    {
      id: 'lastAccessAt',
      header: 'Último acesso',
      cell: ({ lastAccessAt }) => activityText(lastAccessAt, now),
      sortValue: ({ lastAccessAt }) => date(lastAccessAt),
    },
  ];
  return (
    <>
      <FilterPills
        label="Filtrar as pessoas"
        options={[
          { value: 'ANY', label: 'Todas', count: all.length },
          { value: 'ACCEPTED', label: 'Aceitaram', count: accepted },
          { value: 'MISSING', label: 'Faltam', count: all.length - accepted },
        ]}
        value={filter}
        onChange={(next) => {
          setFilter(next);
          parts.restart();
        }}
      />
      <ListBar count={parts.count} {...{ view, onView }} />
      {view === 'TABLE' ? (
        tableFrame(
          <DataTable
            caption="Aceites por pessoa"
            columns={columns}
            rows={parts.shown}
            rowKey={({ id }) => id}
            minWidth={760}
            empty={NOTHING}
          />,
        )
      ) : parts.shown.length === 0 ? (
        NOTHING
      ) : (
        <ul className="grid grid-cols-1 gap-3 @min-[640px]:grid-cols-2 @min-[960px]:grid-cols-3">
          {parts.shown.map((person) => (
            <li key={person.id} className={CARD}>
              <div className="flex items-start gap-3">
                <UserAvatar
                  initials={initialsOf(person.name)}
                  color={personColor(person.id)}
                />
                <span className="flex min-w-0 flex-col gap-0.5 text-[13px] leading-[1.4] wrap-anywhere text-subtle">
                  <strong className="text-sm font-semibold text-foreground">
                    {person.name}
                  </strong>
                  {person.role} · {person.clinics}
                  <span>
                    Último acesso:{' '}
                    {activityText(person.lastAccessAt, now).toLowerCase()}
                  </span>
                </span>
              </div>
              <span className="self-start">
                <AcceptedTag at={person.acceptedAt} now={now} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {parts.more}
    </>
  );
}

const MODES = [
  { value: 'CLINIC', label: 'Por clínica' },
  { value: 'PERSON', label: 'Por pessoa' },
] as const;

/** Quem aceitou a versão em vigor e quem falta. */
export function Acceptances({ documentView }: { documentView: DocumentView }) {
  const { kind, totals } = documentView;
  const isContract = kind === 'DATA_PROCESSING_AGREEMENT';
  const [mode, setMode] = useState<'CLINIC' | 'PERSON'>('CLINIC');
  const [view, setView] = useState<ListView>('CARDS');
  const query = useAcceptances(kind, true);
  const list = query.data?.clinics;
  const props = { documentView, view, onView: setView };
  return (
    <SectionCard
      icon="team"
      title={`Quem aceitou a v${currentOf(documentView)?.version ?? ''} e quem falta`}
      subtitle={
        totals &&
        (isContract
          ? `${totals.completeClinics} de ${clinicsText(totals.clinics)}. As canceladas ficam fora.`
          : `${totals.acceptedPeople} de ${peopleText(totals.people)}, em ${clinicsText(totals.clinics)}. As clínicas canceladas ficam fora.`)
      }
      actionBelow
      action={
        !isContract && (
          <Segmented
            label="Ver os aceites"
            options={MODES}
            value={mode}
            onChange={setMode}
          />
        )
      }
    >
      {list ? (
        mode === 'CLINIC' || isContract ? (
          <ByClinic list={list} {...props} />
        ) : (
          <ByPerson list={list} {...props} />
        )
      ) : query.isError ? (
        <LoadFailure query={query} />
      ) : (
        <>
          <LoadingLabel />
          <Skeleton className="h-[34px]" />
          <Skeleton className="h-[340px] rounded-xl" />
        </>
      )}
    </SectionCard>
  );
}
