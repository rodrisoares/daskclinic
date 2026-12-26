import { useRef, useState } from 'react';
import { Link } from 'react-router';
import type { Column } from '@/components/data-table/columns';
import { DataTable } from '@/components/data-table/data-table';
import type { Sort } from '@/components/data-table/sort';
import { EditPatientDialog } from '@/components/patients/edit-patient-dialog';
import { SoonLink } from '@/components/soon-link';
import { WriteButton } from '@/components/subscription/write-button';
import { Button } from '@/components/ui/button';
import { LoadFailure } from '@/components/ui/load-failure';
import { EmptyState } from '@/components/ui/screen-state';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { StatusTag } from '@/components/ui/status-tag';
import { useDialog } from '@/hooks/use-dialog';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { applyMask } from '@/lib/format/masks';
import { PATIENTS_PATH } from '@/lib/patients/paths';
import { usePatientAccess } from '@/lib/patients/patient-access';
import { NO_FILTERS, toQuery } from '@/lib/patients/patient-filters';
import {
  capitalized,
  entryText,
  MISSING_LABELS,
  patientsText,
} from '@/lib/patients/patient-texts';
import type { PatientRow } from '@/lib/patients/patients-api';
import { usePatients } from '@/lib/patients/use-patients';
import { activeClinicOf, joinNames } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import { cn } from '@/lib/utils';
import { PlaceholderPage } from '@/pages/placeholder-page';

const TITLE = 'Cadastros incompletos';

function columnsOf(
  timeZone: string,
  onComplete: (patient: PatientRow) => void,
): Column<PatientRow>[] {
  return [
    {
      id: 'name',
      header: 'Paciente',
      width: '24%',
      sortValue: ({ name }) => name,
      cell: ({ name, contactPhone }) => (
        <span className="flex min-w-0 flex-col gap-[3px]">
          <span className="text-sm font-medium wrap-anywhere">{name}</span>
          <span className="text-xs font-normal text-subtle">
            {contactPhone && applyMask('phone', contactPhone)}
          </span>
        </span>
      ),
    },
    {
      id: 'createdAt',
      header: 'Como entrou',
      sortValue: ({ createdAt }) => createdAt,
      cell: (patient) => (
        <span className="text-label">{entryText(patient, timeZone)}</span>
      ),
    },
    {
      id: 'missing',
      header: 'O que falta',
      sortValue: ({ missing }) => missing.length,
      cell: ({ missing, duplicates }) => {
        const same = duplicates.filter(({ reason }) => reason === 'PHONE');
        return (
          <span className="flex min-w-0 flex-col gap-1.5">
            <span className="flex flex-wrap gap-1 max-md:justify-end">
              {missing.map((item) => (
                <StatusTag
                  key={item}
                  tone="warning"
                  className="px-2 whitespace-normal"
                >
                  {capitalized(MISSING_LABELS[item])}
                </StatusTag>
              ))}
            </span>
            {same.length > 0 && (
              <span className="text-xs wrap-anywhere text-notice-laranja-text">
                Mesmo celular de {joinNames(same.map(({ name }) => name))}.{' '}
                <SoonLink className="font-medium text-current max-md:py-2">
                  Comparar antes de completar
                </SoonLink>
              </span>
            )}
          </span>
        );
      },
    },
    {
      id: 'nextVisit',
      header: 'Próximo horário',
      dash: true,
      sortValue: () => null,
      cell: () => null,
    },
    {
      id: 'actions',
      kind: 'actions',
      width: '130px',
      cell: (patient) => (
        <WriteButton
          variant="secondary"
          size="sm"
          className="border-brand text-link"
          onClick={() => onComplete(patient)}
        >
          Completar<span className="sr-only"> {patient.name}</span>
        </WriteButton>
      ),
    },
  ];
}

function IncompleteList({ timeZone }: { timeZone: string }) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const Title = isDesktop ? 'h1' : 'h2';
  const [sort, setSort] = useState<Sort>(NO_FILTERS.sort);
  const [page, setPage] = useState(1);
  const editing = useDialog<PatientRow>();
  const listRef = useRef<HTMLElement>(null);
  const query = usePatients(
    toQuery({ ...NO_FILTERS, incomplete: true, sort, page }),
  );
  const { data, isPlaceholderData } = query;
  const pages = data ? Math.ceil(data.total / data.pageSize) : 1;
  const go = (next: number) => {
    setPage(next);
    listRef.current?.scrollIntoView?.({ block: 'start' });
    listRef.current?.focus({ preventScroll: true });
  };

  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      <nav aria-label="Você está em" className="text-[13px] text-subtle">
        <Link
          to={PATIENTS_PATH}
          className="font-medium text-link hover:underline max-md:inline-block max-md:py-2.5"
        >
          Pacientes
        </Link>{' '}
        › <span aria-current="page">{TITLE}</span>
      </nav>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Title className="font-heading text-2xl leading-tight font-semibold">
          {TITLE}
        </Title>
        {data ? (
          <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-tag-warning-bg px-2 text-[13px] font-bold text-tag-warning-text">
            {data.summary.incomplete}
          </span>
        ) : (
          !query.isError && <Skeleton className="h-6 w-7 rounded-full" />
        )}
      </div>
      <p className="max-w-[860px] text-sm leading-normal text-label">
        Cadastros feitos às pressas, só com nome e celular. Falta o CPF ou a
        data de nascimento, ou é menor de idade e ainda não tem responsável: sem
        esses dados não sai recibo com CPF, o paciente não consegue confirmar
        presença pelo link geral da clínica e, no caso de menor, o atendimento
        não começa.
      </p>
      {data ? (
        <section
          ref={listRef}
          tabIndex={-1}
          aria-label="Lista de cadastros incompletos"
          className="min-w-0 scroll-mt-20 rounded-xl border border-surface-border bg-surface outline-none"
        >
          <div
            aria-busy={isPlaceholderData}
            className={cn(isPlaceholderData && 'opacity-60')}
          >
            <DataTable
              caption="Cadastros incompletos"
              columns={columnsOf(timeZone, editing.show)}
              rows={data.patients}
              rowKey={({ id }) => id}
              sort={sort}
              onSortChange={(next) => {
                setSort(next);
                setPage(1);
              }}
              minWidth={760}
              empty={
                <EmptyState
                  title="Nenhum cadastro incompleto"
                  action={
                    <Link
                      to={PATIENTS_PATH}
                      className="text-sm font-medium text-link underline hover:no-underline max-md:py-3"
                    >
                      Voltar para a lista de pacientes
                    </Link>
                  }
                />
              }
            />
          </div>
          {pages > 1 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-surface-border px-4 py-3 text-[13px] text-subtle">
              <span role="status">
                Página {data.page} de {pages} · {patientsText(data.total)}
              </span>
              <div className="ml-auto flex gap-1.5 max-md:w-full max-md:[&>button]:h-11 max-md:[&>button]:flex-1">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={data.page <= 1 || isPlaceholderData}
                  onClick={() => go(data.page - 1)}
                >
                  Anterior
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={data.page >= pages || isPlaceholderData}
                  onClick={() => go(data.page + 1)}
                >
                  Próxima
                </Button>
              </div>
            </div>
          )}
        </section>
      ) : query.isError ? (
        <LoadFailure query={query} />
      ) : (
        <div className="rounded-xl border border-surface-border bg-surface">
          <LoadingLabel />
          {[0, 1, 2].map((row) => (
            <div
              key={row}
              className="border-b border-overlay-divider px-4 py-3.5 last:border-b-0"
            >
              <Skeleton className="h-[180px] rounded-lg md:h-9" />
            </div>
          ))}
        </div>
      )}
      {editing.target && (
        <EditPatientDialog
          key={editing.round}
          {...editing.props}
          target={editing.target}
          tags={data?.tags ?? []}
          timeZone={timeZone}
          fromIncomplete
        />
      )}
    </div>
  );
}

/** Pacientes › Cadastros incompletos, para quem pode completar. */
export function IncompletePatientsPage() {
  const { canEdit } = usePatientAccess();
  const clinic = activeClinicOf(useSession().session);
  if (!canEdit || !clinic) return <PlaceholderPage missing />;
  return <IncompleteList key={clinic.id} timeZone={clinic.timezone} />;
}
