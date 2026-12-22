import { DataTable } from '@/components/data-table/data-table';
import type { Column } from '@/components/data-table/columns';
import { roleOf } from '@/lib/session/person';
import type { SessionClinic } from '@/lib/session/session-api';

const fullRole = (clinic: SessionClinic) =>
  [roleOf(clinic), ...(clinic.alsoAttends ? ['também atende'] : [])].join(
    ' · ',
  );

const COLUMNS: Column<SessionClinic>[] = [
  {
    id: 'name',
    header: 'Clínica',
    width: '40%',
    cell: ({ name }) => <span className="font-medium">{name}</span>,
    sortValue: ({ name }) => name,
  },
  {
    id: 'role',
    header: 'Seu papel',
    cell: fullRole,
    sortValue: fullRole,
  },
  {
    id: 'joinedAt',
    header: 'Desde',
    width: '20%',
    cell: ({ joinedAt }) => new Date(joinedAt).toLocaleDateString('pt-BR'),
    sortValue: ({ joinedAt }) => new Date(joinedAt),
  },
];

/** As clínicas de quem está no sistema, com o papel em cada uma. */
export function ClinicsTable({ clinics }: { clinics: SessionClinic[] }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-[15px] font-semibold">Suas clínicas</h3>
      <div className="overflow-hidden rounded-xl border border-surface-border">
        <DataTable
          caption="Suas clínicas"
          columns={COLUMNS}
          rows={clinics}
          rowKey={({ id }) => id}
          defaultSort={{ column: 'name', direction: 'asc' }}
          minWidth={420}
          empty={null}
        />
      </div>
      <p className="text-xs text-subtle">
        Para sair de uma clínica, fale com quem administra ela.
      </p>
    </div>
  );
}
