import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { NotificationPage } from '@/lib/notifications/notifications-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { changed, notification, pageOf, SECURITY } from '@/test/notifications';
import { renderApp } from '@/test/render-app';

const READ = notification({
  id: 'lido',
  title: 'Paciente chegou',
  isRead: true,
});
let page: NotificationPage;
let asked: URLSearchParams[];
let actions: { action: string; body: unknown }[];

afterEach(() => vi.unstubAllGlobals());
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  page = pageOf([notification(), READ, SECURITY]);
  asked = [];
  actions = [];
  server.use(
    http.get(apiUrl('/notifications'), ({ request }) => {
      asked.push(new URL(request.url).searchParams);
      return HttpResponse.json(page);
    }),
    http.post(apiUrl('/notifications/:action'), async ({ request, params }) => {
      const body = (await request.json().catch(() => ({}))) as {
        ids?: string[];
      };
      actions.push({ action: String(params.action), body });
      if (params.action === 'undo') {
        return new HttpResponse(null, { status: 204 });
      }
      const ids = body.ids ?? ['lido'];
      const loose = ids.filter((id) => id !== 'seguranca');
      return HttpResponse.json(
        params.action === 'read'
          ? changed(ids)
          : changed(loose, { fixed: ids.length - loose.length }),
      );
    }),
  );
});

async function open(
  as: 'ana' | 'fernanda' | 'carla' | 'bruno' | 'julia' = 'ana',
) {
  const platform = as === 'bruno' || as === 'julia';
  const app = renderApp(platform ? '/plataforma/meus-avisos' : '/app/avisos', {
    as,
  });
  await screen.findByText('Selecionar todos desta página');
  return app;
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const last = () => Object.fromEntries(asked.at(-1) ?? []);
const row = (title: string) =>
  within(screen.getByRole('link', { name: new RegExp(title) }).closest('li')!);

describe('central de avisos', () => {
  it('mostra a lista por dia, com as contagens e os botões de cada aviso', async () => {
    await open();
    expect(
      screen.getByRole('heading', { name: 'Central de avisos' }),
    ).toBeVisible();
    expect(
      screen.getByText(/no seu sino na Clínica Modelo\. Clique/),
    ).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Hoje' })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Não lidos1' })).toBeVisible();
    expect(
      screen.getByText('Mostrando 3 de 3 avisos · página 1 de 1'),
    ).toBeVisible();
    expect(row('Estoque baixo').getByTitle('Adiar')).toBeVisible();
    expect(row('Novo acesso|Segurança').getByText('Fixo')).toBeVisible();
    expect(row('Segurança').queryByTitle('Remover')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Páginas' })).toBeNull();
  });

  it.each([
    ['ana', 9, 'de segurança, de acesso do suporte e de assinatura'],
    ['fernanda', 6, 'de mudança nas suas permissões'],
    ['carla', 5, 'de segurança e de acesso do suporte'],
    ['bruno', 6, 'Os avisos de segurança são fixos'],
    ['julia', 4, 'Os avisos de segurança são fixos'],
  ] as const)(
    '%s tem os tipos e os fixos do papel',
    async (as, types, note) => {
      await open(as);
      const pills = within(screen.getByRole('group', { name: 'Tipo' }));
      expect(pills.getAllByRole('button')).toHaveLength(types + 1);
      expect(screen.getByRole('note')).toHaveTextContent(note);
    },
  );

  it('filtra por texto, tipo, período e aba; "Limpar filtros" volta', async () => {
    const { user } = await open();
    await user.type(
      screen.getByPlaceholderText('Buscar no título ou no texto do aviso'),
      'toxina',
    );
    await waitFor(() => expect(last()).toMatchObject({ search: 'toxina' }));
    // Uma busca só, e não uma por letra.
    expect(asked).toHaveLength(2);
    await user.click(button(/^Estoque2/));
    await user.type(screen.getByLabelText('Desde'), '2026-12-01');
    await user.click(screen.getByRole('tab', { name: /^Lidos/ }));
    await waitFor(() =>
      expect(last()).toEqual({
        tab: 'read',
        page: '1',
        search: 'toxina',
        category: 'stock',
        from: '2026-12-01',
      }),
    );
    await user.click(button('Limpar filtros'));
    await waitFor(() => expect(last()).toEqual({ tab: 'read', page: '1' }));
  });

  it('um período ao contrário avisa e não filtra', async () => {
    const { user } = await open();
    await user.type(screen.getByLabelText('Desde'), '2026-12-10');
    await user.type(screen.getByLabelText('Até'), '2026-12-01');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'A data de início é depois da data final.',
    );
    expect(asked.some((query) => query.has('to'))).toBe(false);
  });

  it('as setas do teclado andam entre as abas', async () => {
    const { user } = await open();
    await user.click(screen.getByRole('tab', { name: /^Todos/ }));
    await user.keyboard('{ArrowLeft}');
    const snoozed = screen.getByRole('tab', { name: /^Adiados/ });
    expect(snoozed).toHaveFocus();
    expect(snoozed).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('note')).toHaveTextContent('Os avisos adiados');
  });

  it('abrir um aviso o marca como lido', async () => {
    const { user, path } = await open();
    await user.click(screen.getByRole('link', { name: /Estoque baixo/ }));
    expect(path()).toBe('/app/estoque');
    await waitFor(() =>
      expect(actions).toEqual([
        { action: 'read', body: { ids: ['estoque'], isRead: true } },
      ]),
    );
  });

  it('o botão da linha marca e desmarca, sem aviso curto', async () => {
    const { user } = await open();
    await user.click(button('Marcar como lido: Estoque baixo'));
    await user.click(button('Marcar como não lido: Paciente chegou'));
    await waitFor(() => expect(actions).toHaveLength(2));
    expect(actions[1].body).toEqual({ ids: ['lido'], isRead: false });
    expect(screen.queryByText('Desfazer')).toBeNull();
  });

  it('remover avisa, desfaz e devolve o foco à aba', async () => {
    const { user } = await open();
    await user.click(button('Remover: Paciente chegou'));
    await screen.findByText('Aviso removido.');
    expect(screen.getByRole('tab', { name: /^Todos/ })).toHaveFocus();
    await user.click(screen.getByText('Desfazer'));
    await screen.findByText('Pronto, desfeito.');
    expect(actions.map(({ action }) => action)).toEqual(['remove', 'undo']);
  });

  it('"Limpar lidos" diz que os fixos ficam', async () => {
    server.use(
      http.post(apiUrl('/notifications/clear-read'), () =>
        HttpResponse.json(changed(['a', 'b'], { fixed: 1 })),
      ),
    );
    const { user } = await open();
    await user.click(button('Limpar lidos'));
    await screen.findByText('2 avisos lidos removidos. Os fixos ficam.');
  });

  it('sem não lidos nem lidos soltos, os botões do alto ficam desligados', async () => {
    page = pageOf([SECURITY]);
    await open();
    expect(button('Marcar todos como lidos')).toBeDisabled();
    expect(button('Limpar lidos')).toBeDisabled();
  });
});

describe('adiar', () => {
  it('para amanhã às 9h', async () => {
    const { user } = await open();
    await user.click(button('Adiar: Estoque baixo'));
    await user.click(
      await screen.findByRole('button', { name: /^Amanhã às 9h/ }),
    );
    await screen.findByText('Aviso adiado. Volta amanhã, às 09:00.');
    expect(actions[0]).toMatchObject({
      action: 'snooze',
      body: {
        ids: ['estoque'],
        until: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T09:00$/) as string,
      },
    });
  });

  it('com data e hora livres, confere antes de mandar', async () => {
    const { user } = await open();
    await user.click(button('Adiar: Estoque baixo'));
    await user.click(await screen.findByText('Escolher data e hora…'));
    expect(
      screen.getByText('Horário de Brasília. De 5 minutos a 90 dias.'),
    ).toBeVisible();
    await user.click(button('Adiar'));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Escolha a data e a hora.',
    );
    await user.type(screen.getByLabelText('Data'), '2020-01-01');
    await user.type(screen.getByLabelText('Hora'), '10:00');
    expect(screen.queryByRole('alert')).toBeNull();
    await user.click(button('Adiar'));
    expect(screen.getByRole('alert')).toHaveTextContent('pelo menos 5 minutos');
    await user.click(button('Cancelar'));
    expect(await screen.findByText('Daqui a 1 hora')).toBeVisible();
    expect(actions).toEqual([]);
  });

  it('um adiado diz quando volta e pode ser cancelado ou mudado', async () => {
    page = pageOf([
      notification({
        snoozedUntil: new Date(
          Date.now() + 100 * 24 * 60 * 60_000,
        ).toISOString(),
      }),
    ]);
    const { user } = await open();
    expect(screen.getByText(/^Volta /)).toBeVisible();
    expect(button('Mudar o adiamento: Estoque baixo')).toBeVisible();
    expect(screen.queryByTitle('Marcar como lido')).toBeNull();
    await user.click(button('Cancelar o adiamento: Estoque baixo'));
    await screen.findByText(
      'Adiamento cancelado. O aviso voltou como não lido e está no sino.',
    );
  });
});

describe('seleção', () => {
  it('as ações valem para os selecionados, e os fixos ficam de fora', async () => {
    const { user } = await open();
    await user.click(screen.getByLabelText('Selecionar todos desta página'));
    const bar = within(
      screen.getByRole('region', { name: 'Ações nos avisos selecionados' }),
    );
    expect(bar.getByText('3 avisos selecionados')).toBeVisible();
    expect(
      bar.getByText('1 fixo fica de fora de Adiar e Remover.'),
    ).toBeVisible();
    // O aviso curto aparece acima da barra.
    const lift = () =>
      document.documentElement.style.getPropertyValue('--toast-lift');
    expect(lift()).toBe('8px');
    await user.click(bar.getByRole('button', { name: 'Remover' }));
    await screen.findByText(
      '2 avisos removidos. 1 aviso fixo ficou de fora: ele não pode ser removido.',
    );
    await waitFor(() =>
      expect(screen.queryByText(/selecionados?$/)).toBeNull(),
    );
    expect(lift()).toBe('');
  });

  it('marca só os que mudam', async () => {
    const { user } = await open();
    await user.click(screen.getByLabelText('Selecionar todos desta página'));
    await user.click(button('Marcar como não lidos'));
    await screen.findByText('2 avisos marcados como não lidos.');
    expect(actions[0].body).toEqual({
      ids: ['lido', 'seguranca'],
      isRead: false,
    });
  });

  it('só com fixos, Adiar e Remover ficam desligados; mudar de aba limpa', async () => {
    const { user } = await open();
    await user.click(screen.getByLabelText(/^Selecionar o aviso Segurança/));
    expect(button('Adiar os avisos selecionados')).toBeDisabled();
    expect(button('Remover')).toBeDisabled();
    await user.click(screen.getByRole('tab', { name: /^Lidos/ }));
    expect(screen.queryByText('1 aviso selecionado')).toBeNull();
  });
});

describe('páginas, vazio e erro', () => {
  it('"Próxima" busca a outra página e limpa a seleção', async () => {
    page = pageOf([notification()], { total: 41 });
    const { user } = await open();
    expect(button('Anterior')).toBeDisabled();
    expect(screen.getByText(/Página 1 de 3\.$/)).toBeVisible();
    await user.click(screen.getByLabelText(/^Selecionar o aviso/));
    page = { ...page, page: 2 };
    await user.click(button('Próxima'));
    await screen.findByText(/Página 2 de 3\.$/);
    expect(last()).toEqual({ tab: 'all', page: '2' });
    expect(screen.queryByText('1 aviso selecionado')).toBeNull();
    expect(button('Anterior')).toBeEnabled();
  });

  it('vazia, diz o que esperar; com filtro, oferece limpar', async () => {
    page = pageOf([]);
    const { user } = renderApp('/app/avisos', { as: 'ana' });
    await screen.findByText('Nenhum aviso por aqui');
    await user.click(screen.getByRole('tab', { name: /^Não lidos/ }));
    await screen.findByText('Nenhum aviso não lido');
    await user.click(button(/^Agenda0/));
    await screen.findByText('Nenhum aviso com estes filtros');
    expect(screen.getAllByText('Limpar filtros')).toHaveLength(2);
  });

  it('se a lista não chega, deixa tentar de novo', async () => {
    server.use(
      http.get(
        apiUrl('/notifications'),
        () => apiErrorResponse(403, 'FORBIDDEN', 'Sem acesso.'),
        { once: true },
      ),
    );
    const { user } = renderApp('/app/avisos', { as: 'ana' });
    await screen.findByText('Sem acesso.');
    await user.click(button('Tentar de novo'));
    expect(await screen.findByText('Estoque baixo')).toBeVisible();
  });
});
