import { DataTable } from '@/components/data-table/data-table';
import type { Column } from '@/components/data-table/columns';
import { StatusTag } from '@/components/ui/status-tag';
import type { LegalVersion, PendingDocument } from '@/lib/legal/legal-api';
import { effectiveDate } from '@/lib/legal/legal-documents';

interface Row extends LegalVersion {
  accepted: boolean;
}

const situation = ({ accepted }: Row) =>
  accepted ? 'Aceita' : 'Falta o seu aceite';

const COLUMNS: Column<Row>[] = [
  {
    id: 'version',
    header: 'Versão',
    cell: ({ version }) => (
      <span className="font-semibold">Versão {version}</span>
    ),
    sortValue: ({ version }) => version,
  },
  {
    id: 'effectiveAt',
    header: 'Vale desde',
    cell: ({ effectiveAt }) => effectiveDate(effectiveAt),
    sortValue: ({ effectiveAt }) => new Date(effectiveAt),
  },
  {
    id: 'situation',
    header: 'Situação',
    cell: (row) => (
      <StatusTag tone={row.accepted ? 'success' : 'warning'}>
        {situation(row)}
      </StatusTag>
    ),
    sortValue: situation,
  },
];

/** A versão nova e as que a pessoa já aceitou. */
export function VersionHistory({ document }: { document: PendingDocument }) {
  const rows: Row[] = [
    { ...document, accepted: false },
    ...document.accepted.map((item) => ({ ...item, accepted: true })),
  ];
  return (
    <div className="overflow-hidden rounded-xl border border-surface-border bg-surface">
      <DataTable
        caption="Versões do documento"
        columns={COLUMNS}
        rows={rows}
        rowKey={({ version }) => String(version)}
        defaultSort={{ column: 'effectiveAt', direction: 'desc' }}
        minWidth={320}
        empty={null}
      />
    </div>
  );
}
