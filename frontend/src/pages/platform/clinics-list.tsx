import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { DataTable } from '@/components/data-table/data-table';
import type { Column } from '@/components/data-table/columns';
import type { Sort } from '@/components/data-table/sort';
import { buttonStyles } from '@/components/ui/button-styles';
import {
  CLINIC_HEADERS,
  clinicHeader,
  activityText,
  clinicAlert,
  cycleText,
  freeSeatsText,
  holderText,
  isBeforePaying,
} from '@/lib/platform/clinic-texts';
import type { ClinicSummary } from '@/lib/platform/clinics-api';
import { clinicPath } from '@/lib/platform/paths';
import { platformDate } from '@/lib/platform/platform-days';
import { cn } from '@/lib/utils';
import { AlertLine, ClinicTags } from './platform-parts';

interface ListProps {
  clinics: ClinicSummary[];
  now: number;
}

const beforePaying = (clinic: ClinicSummary) =>
  clinic.monthlyCents !== null && isBeforePaying(clinic);

function CardRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-subtle">{label}</dt>
      <dd className="min-w-0 wrap-anywhere">{children}</dd>
    </>
  );
}

/** As clínicas em cartões, com o que cada uma tem de urgente. */
export function ClinicCards({
  clinics,
  now,
  withValues,
}: ListProps & { withValues: boolean }) {
  return (
    <ul className="grid grid-cols-1 gap-3 @min-[640px]:grid-cols-2 @min-[960px]:grid-cols-3">
      {clinics.map((clinic) => {
        const alert = clinicAlert(clinic, now);
        const free = freeSeatsText(clinic);
        return (
          <li key={clinic.id} className="flex min-w-0">
            <article
              aria-label={clinic.name}
              className="flex min-w-0 flex-1 flex-col gap-3 rounded-[14px] border border-surface-border bg-surface px-4 py-4 md:px-5 md:py-[18px]"
            >
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                <div className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
                  <h3 className="text-base leading-[1.3] font-semibold wrap-anywhere">
                    {clinic.name}
                  </h3>
                  <span className="text-[13px] leading-[1.4] wrap-anywhere text-subtle">
                    {holderText(clinic)}
                  </span>
                </div>
                <ClinicTags clinic={clinic} />
              </div>
              <dl className="grid grid-cols-[118px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px] leading-[1.45]">
                <CardRow label={withValues ? 'Ciclo e valor' : 'Ciclo'}>
                  {cycleText(clinic)}
                  {beforePaying(clinic) && (
                    <span className="block text-xs text-subtle">
                      ao assinar
                    </span>
                  )}
                </CardRow>
                <CardRow label="Vagas">
                  {clinic.usedSeats} de {clinic.seats} em uso
                  {free && ` · ${free}`}
                </CardRow>
                <CardRow label="Criada em">
                  {platformDate(clinic.createdAt)}
                </CardRow>
                <CardRow label="Última atividade">
                  {activityText(clinic.lastActivityAt, now)}
                </CardRow>
              </dl>
              {alert && <AlertLine alert={alert} />}
              <Link
                to={clinicPath(clinic.id)}
                className={cn(
                  buttonStyles({ variant: 'secondary', size: 'md' }),
                  'mt-auto self-start max-md:h-11 max-md:self-stretch',
                )}
              >
                Abrir a clínica
                <span className="sr-only"> {clinic.name}</span>
              </Link>
            </article>
          </li>
        );
      })}
    </ul>
  );
}

const ALERT_TEXT = {
  error: 'text-error-text',
  warning: 'text-warning-soft-text',
  info: 'text-info-text',
  success: 'text-success-soft-text',
};

/** As clínicas em tabela. Quem ordena é a API: a lista vem em partes. */
export function ClinicTable({
  clinics,
  now,
  sort,
  onSort,
  withValues,
  empty,
}: ListProps & {
  sort: Sort | undefined;
  onSort: (sort: Sort) => void;
  withValues: boolean;
  empty: ReactNode;
}) {
  const columns: Column<ClinicSummary>[] = [
    {
      id: 'name',
      header: CLINIC_HEADERS.name,
      width: '30%',
      cell: (clinic) => {
        const alert = clinicAlert(clinic, now);
        return (
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="font-semibold wrap-anywhere">{clinic.name}</span>
            <span className="text-xs font-normal wrap-anywhere text-subtle">
              {holderText(clinic)}
            </span>
            {alert && (
              <span
                className={cn(
                  'text-xs font-normal wrap-anywhere',
                  ALERT_TEXT[alert.tone],
                )}
              >
                {alert.text}
              </span>
            )}
          </span>
        );
      },
      sortValue: ({ name }) => name,
    },
    {
      id: 'situation',
      header: CLINIC_HEADERS.situation,
      width: '14%',
      cell: (clinic) => (
        <ClinicTags clinic={clinic} className="max-md:justify-end" />
      ),
      sortValue: ({ situation }) => situation,
    },
    {
      id: 'cycle',
      header: clinicHeader('cycle', withValues),
      width: withValues ? '17%' : '10%',
      cell: (clinic) => (
        <>
          {cycleText(clinic).replace(' por mês', '')}
          {beforePaying(clinic) && (
            <span className="block text-xs text-subtle">ao assinar</span>
          )}
        </>
      ),
      sortValue: ({ cycle }) => cycle,
    },
    {
      id: 'seats',
      header: CLINIC_HEADERS.seats,
      width: '10%',
      cell: (clinic) => (
        <>
          {clinic.usedSeats} de {clinic.seats}
          <span className="sr-only"> vagas em uso</span>
          {freeSeatsText(clinic) && (
            <span className="block text-xs text-subtle">
              {freeSeatsText(clinic)}
            </span>
          )}
        </>
      ),
      sortValue: ({ seats }) => seats,
    },
    {
      id: 'createdAt',
      header: CLINIC_HEADERS.createdAt,
      width: '10%',
      cell: ({ createdAt }) => platformDate(createdAt),
      sortValue: ({ createdAt }) => createdAt,
    },
    {
      id: 'lastActivityAt',
      header: CLINIC_HEADERS.lastActivityAt,
      width: '12%',
      cell: ({ lastActivityAt }) => activityText(lastActivityAt, now),
      sortValue: ({ lastActivityAt }) => lastActivityAt,
    },
    {
      id: 'open',
      kind: 'actions',
      width: '7%',
      cell: ({ id, name }) => (
        <Link
          to={clinicPath(id)}
          className={buttonStyles({ variant: 'secondary', size: 'sm' })}
        >
          Abrir
          <span className="sr-only"> {name}</span>
        </Link>
      ),
    },
  ];
  return (
    <div className="overflow-hidden rounded-[14px] border border-surface-border bg-surface">
      <DataTable
        caption="Clínicas"
        columns={columns}
        rows={clinics}
        rowKey={({ id }) => id}
        sort={sort}
        onSortChange={onSort}
        minWidth={860}
        empty={empty}
      />
    </div>
  );
}
