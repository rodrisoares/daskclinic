import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/screen-state';
import { renderInRouter } from '@/test/render-in-router';
import { setViewportWidth } from '@/test/viewport';
import type { Column } from './columns';
import { DataTable } from './data-table';
import type { DataTableProps } from './data-table';

interface Row {
  id: string;
  name: string;
  balance: number | null;
}

const ROWS: Row[] = [
  { id: 'b', name: 'Bia', balance: 900 },
  { id: 'z', name: 'Zélia', balance: null },
  { id: 'a', name: 'Álvaro', balance: 10000 },
];

const onEdit = vi.fn<(id: string) => void>();

const COLUMNS: Column<Row>[] = [
  {
    id: 'name',
    header: 'Paciente',
    cell: (row) => row.name,
    sortValue: (row) => row.name,
  },
  {
    id: 'balance',
    header: 'Saldo',
    align: 'right',
    cell: (row) => row.balance,
    sortValue: (row) => row.balance,
  },
  {
    id: 'actions',
    kind: 'actions',
    cell: (row) => <Button onClick={() => onEdit(row.id)}>Editar</Button>,
  },
];

function show(props: Partial<DataTableProps<Row>> = {}) {
  return renderInRouter(
    <DataTable
      caption="Pacientes"
      columns={COLUMNS}
      rows={ROWS}
      rowKey={(row) => row.id}
      defaultSort={{ column: 'name', direction: 'asc' }}
      empty={<EmptyState title="Nenhum paciente" />}
      {...props}
    />,
  );
}

const names = () =>
  screen.getAllByRole('rowheader').map((cell) => cell.textContent);
const header = (name: string) =>
  screen.getByRole('columnheader', { name: new RegExp(name) });

let wrapperWidth = 1000;

beforeEach(() => {
  wrapperWidth = 1000;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, 0, wrapperWidth, 100),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  onEdit.mockClear();
});

describe('no computador', () => {
  it('abre na ordem pedida, marcada na coluna', () => {
    show();
    expect(names()).toEqual(['Álvaro', 'Bia', 'Zélia']);
    expect(header('Paciente')).toHaveAttribute('aria-sort', 'ascending');
    expect(header('Paciente')).toHaveTextContent('↑');
    expect(header('Saldo')).toHaveAttribute('aria-sort', 'none');
    expect(header('Saldo')).toHaveTextContent('↕');
  });

  it('o título ordena e, de novo, inverte, com o vazio sempre no fim', async () => {
    const { user } = show();
    await user.click(screen.getByRole('button', { name: 'Saldo' }));
    expect(names()).toEqual(['Bia', 'Álvaro', 'Zélia']);
    await user.click(screen.getByRole('button', { name: 'Saldo' }));
    expect(names()).toEqual(['Álvaro', 'Bia', 'Zélia']);
    expect(header('Saldo')).toHaveAttribute('aria-sort', 'descending');
    expect(header('Paciente')).toHaveAttribute('aria-sort', 'none');
  });

  it('a coluna de botões se chama "Ações" e não ordena', async () => {
    const { user } = show();
    expect(header('Ações')).not.toHaveAttribute('aria-sort');
    expect(within(header('Ações')).queryByRole('button')).toBeNull();
    await user.click(screen.getAllByRole('button', { name: 'Editar' })[0]);
    expect(onEdit).toHaveBeenCalledWith('a');
  });

  it('as colunas de detalhe e de escolha têm o título fixo', () => {
    show({
      columns: [
        COLUMNS[0],
        { id: 'd', kind: 'detail', cell: () => 'ver' },
        { id: 'c', kind: 'choose', cell: () => 'x' },
      ],
    });
    expect(header('Detalhe')).toBeInTheDocument();
    expect(header('Escolher')).toBeInTheDocument();
  });

  it('o total fica no fim, em qualquer ordem', async () => {
    const { user } = show({ totals: { name: 'Total', balance: '109,00' } });
    await user.click(screen.getByRole('button', { name: 'Paciente' }));
    const rows = screen.getAllByRole('row');
    expect(rows.at(-1)).toHaveTextContent('Total109,00');
  });

  it('ordem fixa: sem botões e nas linhas como vieram', () => {
    show({ fixedOrder: true });
    expect(names()).toEqual(['Bia', 'Zélia', 'Álvaro']);
    expect(screen.queryByRole('button', { name: 'Paciente' })).toBeNull();
    expect(header('Paciente')).not.toHaveAttribute('aria-sort');
  });

  it('com a API ordenando, avisa e não mexe nas linhas', async () => {
    const onSortChange = vi.fn();
    const { user } = show({
      sort: { column: 'name', direction: 'asc' },
      onSortChange,
    });
    expect(names()).toEqual(['Bia', 'Zélia', 'Álvaro']);
    await user.click(screen.getByRole('button', { name: 'Paciente' }));
    expect(onSortChange).toHaveBeenCalledWith({
      column: 'name',
      direction: 'desc',
    });
  });
});

describe('estados', () => {
  it('carregando: linhas cinza e o aviso ao leitor de tela', () => {
    show({ rows: [], loading: true });
    expect(screen.getByRole('status')).toHaveTextContent('Carregando...');
    expect(screen.queryByText('Nenhum paciente')).toBeNull();
    expect(screen.queryAllByRole('rowheader')).toHaveLength(0);
  });

  it('ao buscar de novo, as linhas continuam na tela', () => {
    show({ loading: true });
    expect(names()).toHaveLength(3);
  });

  it('vazio', () => {
    show({ rows: [] });
    expect(
      screen.getByRole('heading', { name: 'Nenhum paciente' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('erro, com a nova tentativa', async () => {
    const onRetry = vi.fn();
    const { user } = show({ rows: [], error: { onRetry } });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Não foi possível carregar',
    );
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe('em cartões', () => {
  const cards = () => within(screen.getByRole('list', { name: 'Pacientes' }));
  const titles = () =>
    cards()
      .getAllByRole('listitem')
      .map((card) => card.firstElementChild?.textContent);

  it('no celular, cada linha vira um cartão com título, dados e ações', async () => {
    setViewportWidth(390);
    const { user } = show();
    expect(screen.queryByRole('table')).toBeNull();
    const [first, , last] = cards().getAllByRole('listitem');
    expect(first).toHaveTextContent('ÁlvaroSaldo10000Editar');
    // Um dado vazio não deixa o rótulo sozinho.
    expect(last).not.toHaveTextContent('Saldo');
    await user.click(within(first).getByRole('button', { name: 'Editar' }));
    expect(onEdit).toHaveBeenCalledWith('a');
  });

  it('também onde a tabela não cabe', () => {
    wrapperWidth = 500;
    show();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('"Ordenar por" ordena por qualquer coluna e inverte', async () => {
    setViewportWidth(390);
    const { user } = show();
    await user.click(
      screen.getByRole('button', { name: /Ordenar por: Paciente/ }),
    );
    const sheet = within(screen.getByRole('dialog', { name: 'Ordenar por' }));
    expect(sheet.queryByRole('button', { name: /Ações/ })).toBeNull();
    await user.click(sheet.getByRole('button', { name: /Saldo/ }));
    await user.click(sheet.getByRole('button', { name: /Saldo/ }));
    expect(sheet.getByRole('button', { name: /Saldo/ })).toHaveTextContent('↓');
    await user.click(sheet.getByRole('button', { name: 'Fechar' }));
    expect(titles()).toEqual(['Álvaro', 'Bia', 'Zélia']);
    expect(
      screen.getByRole('button', { name: /Ordenar por: Saldo/ }),
    ).toHaveFocus();
  });

  it('o total é o último cartão', () => {
    setViewportWidth(390);
    show({ totals: { name: 'Total', balance: '109,00' } });
    expect(cards().getAllByRole('listitem').at(-1)).toHaveTextContent(
      'TotalSaldo109,00',
    );
  });

  it('carregando e ordem fixa não mostram o "Ordenar por"', () => {
    setViewportWidth(390);
    const { unmount } = show({ rows: [], loading: true });
    expect(screen.queryByRole('button')).toBeNull();
    unmount();
    show({ fixedOrder: true });
    expect(screen.queryByRole('button', { name: /Ordenar/ })).toBeNull();
  });
});
