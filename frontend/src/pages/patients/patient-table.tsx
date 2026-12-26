import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { DataTable } from '@/components/data-table/data-table';
import type { Column, DataColumn } from '@/components/data-table/columns';
import type { Sort } from '@/components/data-table/sort';
import { PatientChips, PatientTags } from '@/components/patients/patient-chips';
import { WriteButton } from '@/components/subscription/write-button';
import { UserAvatar } from '@/components/user-avatar';
import { applyMask } from '@/lib/format/masks';
import { patientPath } from '@/lib/patients/paths';
import {
  ORIGIN_LABELS,
  sublineOf,
  tagNames,
} from '@/lib/patients/patient-texts';
import type { PatientRow } from '@/lib/patients/patients-api';
import { initialsOf, personColor } from '@/lib/session/person';

export interface PatientListActions {
  /** Quem só consulta não tem os botões. */
  canEdit: boolean;
  /** O cadastro que está sendo reativado agora. */
  reactivating: string | null;
  onEdit: (patient: PatientRow) => void;
  onDeactivate: (patient: PatientRow) => void;
  onReactivate: (patient: PatientRow) => void;
}

/** Editar e Desativar, ou Reativar. */
export function PatientButtons({
  patient,
  compact = false,
  reactivating,
  onEdit,
  onDeactivate,
  onReactivate,
}: {
  patient: PatientRow;
  /** Na tabela, sem caixa. */
  compact?: boolean;
} & Omit<PatientListActions, 'canEdit'>) {
  const variant = compact ? 'link' : 'secondary';
  const name = <span className="sr-only"> {patient.name}</span>;
  return (
    <>
      <WriteButton variant={variant} size="sm" onClick={() => onEdit(patient)}>
        Editar{name}
      </WriteButton>
      {patient.isActive ? (
        <WriteButton
          variant={variant}
          size="sm"
          className="text-error-text"
          onClick={() => onDeactivate(patient)}
        >
          Desativar{name}
        </WriteButton>
      ) : (
        <WriteButton
          variant={variant}
          size="sm"
          loading={reactivating === patient.id}
          loadingText="Reativando..."
          onClick={() => onReactivate(patient)}
        >
          Reativar{name}
        </WriteButton>
      )}
    </>
  );
}

/** Os dados que dependem de telas que ainda não existem. */
const notYet = (id: string, header: string): DataColumn<PatientRow> => ({
  id,
  header,
  dash: true,
  sortValue: () => null,
  cell: () => null,
});

/** A tabela dos pacientes. Quem ordena é a API. */
export function PatientTable({
  patients,
  timeZone,
  sort,
  onSort,
  empty,
  ...actions
}: {
  patients: PatientRow[];
  timeZone: string;
  sort: Sort;
  onSort: (sort: Sort) => void;
  empty: ReactNode;
} & PatientListActions) {
  const { canEdit, ...buttons } = actions;
  const columns: Column<PatientRow>[] = [
    {
      id: 'name',
      header: 'Paciente',
      width: '22%',
      sortValue: ({ name }) => name,
      cell: (patient) => {
        const subline = sublineOf(patient, timeZone);
        return (
          <span className="flex items-start gap-2.5">
            <UserAvatar
              initials={initialsOf(patient.name)}
              color={personColor(patient.id)}
            />
            <span className="flex min-w-0 flex-col items-start gap-1">
              <Link
                to={patientPath(patient.id)}
                className="text-sm font-medium wrap-anywhere text-foreground hover:underline max-md:py-1"
              >
                {patient.name}
              </Link>
              {subline && (
                <span className="text-xs font-normal wrap-anywhere text-subtle">
                  {subline}
                </span>
              )}
              <PatientChips patient={patient} />
            </span>
          </span>
        );
      },
    },
    {
      id: 'phone',
      header: 'Celular',
      dash: true,
      sortValue: ({ contactPhone }) => contactPhone,
      cell: ({ contactPhone }) =>
        contactPhone && (
          <span className="whitespace-nowrap">
            {applyMask('phone', contactPhone)}
          </span>
        ),
    },
    {
      id: 'cpf',
      header: 'CPF',
      dash: true,
      sortValue: ({ cpf }) => cpf,
      cell: ({ cpf }) =>
        cpf && (
          <span className="whitespace-nowrap">{applyMask('cpf', cpf)}</span>
        ),
    },
    {
      id: 'age',
      header: 'Idade',
      dash: true,
      sortValue: ({ age }) => age,
      cell: ({ age }) => age,
    },
    notYet('lastVisit', 'Última visita'),
    notYet('nextVisit', 'Próximo horário'),
    ...(canEdit
      ? [{ ...notYet('balance', 'Saldo pendente'), align: 'right' as const }]
      : []),
    {
      id: 'origin',
      header: 'Origem',
      dash: true,
      sortValue: ({ origin }) => origin,
      cell: ({ origin }) => origin && ORIGIN_LABELS[origin],
    },
    {
      id: 'tags',
      header: 'Etiquetas',
      dash: true,
      width: '13%',
      sortValue: (patient) => tagNames(patient).join(', '),
      cell: (patient) =>
        tagNames(patient).length > 0 ? <PatientTags patient={patient} /> : null,
    },
    ...(canEdit
      ? [
          {
            id: 'actions',
            kind: 'actions' as const,
            width: '142px',
            cell: (patient: PatientRow) => (
              <PatientButtons compact {...{ patient, ...buttons }} />
            ),
          },
        ]
      : []),
  ];
  return (
    <DataTable
      dense
      caption="Pacientes da clínica"
      columns={columns}
      rows={patients}
      rowKey={({ id }) => id}
      sort={sort}
      onSortChange={onSort}
      minWidth={canEdit ? 940 : 820}
      empty={empty}
    />
  );
}
