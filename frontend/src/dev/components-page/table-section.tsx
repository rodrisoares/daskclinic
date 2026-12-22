import { useState } from 'react';
import type { Column } from '@/components/data-table/columns';
import { DataTable } from '@/components/data-table/data-table';
import { APPOINTMENT_STATUSES } from '@/components/ui/appointment-status';
import type { AppointmentStatus } from '@/components/ui/appointment-status';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/screen-state';
import { AppointmentTag } from '@/components/ui/status-tag';
import { useNotify } from '@/hooks/use-notify';
import { formatDate, formatMoney } from '@/lib/format/format';
import { Example } from './section';

interface Row {
  id: string;
  patient: string;
  service: string;
  day: string | null;
  status: AppointmentStatus;
  /** Em centavos. */
  price: number;
}

const ROWS: Row[] = [
  {
    id: '1',
    patient: 'Renata Dias',
    service: 'Limpeza de pele',
    day: '2026-12-22',
    status: 'confirmed',
    price: 18000,
  },
  {
    id: '2',
    patient: 'Juliana Prado',
    service: 'Toxina botulínica',
    day: '2026-12-21',
    status: 'inProgress',
    price: 120000,
  },
  {
    id: '3',
    patient: 'Paula Nunes',
    service: 'Avaliação',
    day: null,
    status: 'requested',
    price: 0,
  },
  {
    id: '4',
    patient: 'Maria Eduarda de Albuquerque Montenegro',
    service: 'Drenagem linfática, pacote de 10 sessões',
    day: '2026-12-18',
    status: 'noShow',
    price: 25000,
  },
];

const TOTAL = ROWS.reduce((sum, row) => sum + row.price, 0);

const VIEWS = [
  { view: 'rows', label: 'Com linhas' },
  { view: 'loading', label: 'Carregando' },
  { view: 'empty', label: 'Vazia' },
  { view: 'error', label: 'Com erro' },
] as const;

type View = (typeof VIEWS)[number]['view'];

export function TableSection() {
  const [view, setView] = useState<View>('rows');
  const notify = useNotify();

  const columns: Column<Row>[] = [
    {
      id: 'patient',
      header: 'Paciente',
      cell: (row) => row.patient,
      sortValue: (row) => row.patient,
    },
    {
      id: 'service',
      header: 'Serviço',
      cell: (row) => row.service,
      sortValue: (row) => row.service,
    },
    {
      id: 'day',
      header: 'Dia',
      cell: (row) => row.day && formatDate(row.day),
      sortValue: (row) => row.day,
    },
    {
      id: 'status',
      header: 'Situação',
      cell: (row) => <AppointmentTag status={row.status} />,
      sortValue: (row) => APPOINTMENT_STATUSES[row.status].label,
    },
    {
      id: 'price',
      header: 'Valor',
      align: 'right',
      cell: (row) => formatMoney(row.price),
      sortValue: (row) => row.price,
    },
    {
      id: 'actions',
      kind: 'actions',
      cell: (row) => (
        <Button
          size="sm"
          variant="secondary"
          aria-label={`Editar ${row.patient}`}
          onClick={() => notify.success(`Editar: ${row.patient}.`)}
        >
          Editar
        </Button>
      ),
    },
  ];

  const table = (caption: string) => (
    <div className="w-full overflow-hidden rounded-2xl border border-surface-border bg-surface">
      <DataTable
        caption={caption}
        columns={columns}
        rows={view === 'rows' ? ROWS : []}
        rowKey={(row) => row.id}
        defaultSort={{ column: 'patient', direction: 'asc' }}
        totals={{ patient: 'Total', price: formatMoney(TOTAL) }}
        loading={view === 'loading'}
        error={
          view === 'error' ? { onRetry: () => setView('rows') } : undefined
        }
        empty={
          <EmptyState
            title="Nenhum agendamento aqui"
            description="Mude os filtros ou a busca para ver mais agendamentos."
          />
        }
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <div
        role="group"
        aria-label="Estado da tabela"
        className="flex flex-wrap gap-2"
      >
        {VIEWS.map((item) => (
          <Button
            key={item.view}
            size="sm"
            variant={view === item.view ? 'primary' : 'secondary'}
            aria-pressed={view === item.view}
            onClick={() => setView(item.view)}
          >
            {item.label}
          </Button>
        ))}
      </div>
      <Example title="Tabela, que vira cartões no celular">
        {table('Agendamentos')}
      </Example>
      <Example title="Num espaço estreito, vira cartões também no computador">
        <div className="w-full max-w-[420px]">
          {table('Agendamentos num espaço estreito')}
        </div>
      </Example>
    </div>
  );
}
