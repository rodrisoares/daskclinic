import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { BellView } from '@/lib/notifications/notifications-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import {
  bellOf,
  changed,
  EMPTY_BELL,
  notification,
  SECURITY,
} from '@/test/notifications';
import { myProfessional } from '@/test/professionals';
import { renderApp } from '@/test/render-app';
import { setViewportWidth } from '@/test/viewport';

const bellIs = (view: BellView) =>
  server.use(
    http.get(apiUrl('/notifications/bell'), () => HttpResponse.json(view)),
  );
const bellButton = (name: string | RegExp) =>
  screen.findByRole('button', { name });

describe('número do sino', () => {
  it.each([
    [1, 'Avisos, 1 não lido', '1'],
    [5, 'Avisos, 5 não lidos', '5'],
    [120, 'Avisos, 120 não lidos', '99+'],
  ])('com %i, diz "%s" e mostra %s', async (unread, name, badge) => {
    bellIs({ ...EMPTY_BELL, unread });
    renderApp('/app/inicio', { as: 'ana' });
    expect(await bellButton(name)).toHaveTextContent(badge);
  });
});

describe.each([
  ['computador', 1280],
  ['celular', 390],
])('painel do sino no %s', (_, width) => {
  const open = async () => {
    setViewportWidth(width);
    const app = renderApp('/app/inicio', { as: 'carla' });
    await app.user.click(await bellButton(/^Avisos, \d/));
    return {
      ...app,
      panel: await screen.findByRole('dialog', { name: 'Avisos' }),
    };
  };

  it('mostra os avisos; clicar num deles o marca como lido e abre a tela', async () => {
    bellIs(bellOf([notification(), SECURITY]));
    let sent: unknown;
    server.use(
      http.post(apiUrl('/notifications/read'), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(changed(['estoque']));
      }),
    );
    const { user, panel, path } = await open();

    expect(within(panel).getAllByRole('listitem')).toHaveLength(2);
    await user.click(
      within(panel).getByRole('link', { name: /Estoque baixo/ }),
    );
    expect(path()).toBe('/app/estoque');
    await waitFor(() =>
      expect(sent).toEqual({ ids: ['estoque'], isRead: true }),
    );
    expect(panel).not.toBeInTheDocument();
  });

  it('com a tela do aviso já aberta, clicar nele a atualiza', async () => {
    const link = '/app/meu-perfil/protocolos';
    bellIs(bellOf([notification({ title: 'Protocolo mudou', link })]));
    let asked = 0;
    server.use(
      http.get(apiUrl('/my-professional'), () => {
        asked += 1;
        return HttpResponse.json(myProfessional());
      }),
      http.post(apiUrl('/notifications/read'), () =>
        HttpResponse.json(changed(['estoque'])),
      ),
    );
    setViewportWidth(width);
    const { user } = renderApp(link, { as: 'carla' });
    await waitFor(() => expect(asked).toBe(1));
    await user.click(await bellButton(/^Avisos, \d/));
    await user.click(
      await screen.findByRole('link', { name: /Protocolo mudou/ }),
    );
    await waitFor(() => expect(asked).toBe(2));
  });

  it('"Marcar como lidos" avisa, e "Desfazer" manda tudo de volta', async () => {
    bellIs(bellOf([notification()]));
    const result = changed(['estoque', 'outro']);
    let undone: unknown;
    server.use(
      http.post(apiUrl('/notifications/read-all'), () =>
        HttpResponse.json(result),
      ),
      http.post(apiUrl('/notifications/undo'), async ({ request }) => {
        undone = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user, panel } = await open();

    await user.click(within(panel).getByText('Marcar como lidos'));
    await screen.findByText('2 avisos marcados como lidos.');
    await user.click(screen.getByText('Desfazer'));
    await screen.findByText('Pronto, desfeito.');
    expect(undone).toEqual({ undo: result.undo });
    expect(
      screen.queryByText('2 avisos marcados como lidos.'),
    ).not.toBeInTheDocument();
  });
});

it('sem não lidos, "Marcar como lidos" fica desligado', async () => {
  bellIs(bellOf([SECURITY]));
  const { user } = renderApp('/app/inicio', { as: 'ana' });
  await user.click(await bellButton('Avisos, nenhum novo'));
  expect(
    await screen.findByRole('button', { name: 'Marcar como lidos' }),
  ).toBeDisabled();
});

it('se os avisos não chegam, o painel deixa tentar de novo', async () => {
  let fail = true;
  server.use(
    http.get(apiUrl('/notifications/bell'), () =>
      fail
        ? apiErrorResponse(403, 'FORBIDDEN', 'Sem acesso.')
        : HttpResponse.json(bellOf([notification()])),
    ),
  );
  const { user } = renderApp('/app/inicio', { as: 'ana' });
  await user.click(await bellButton('Avisos, nenhum novo'));
  await screen.findByText('Sem acesso.');
  fail = false;
  await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
  expect(await screen.findByText('Estoque baixo')).toBeVisible();
});

describe('não lidos de cada clínica', () => {
  const unreadByClinic = { 'clinica-modelo': 1, 'clinica-modelo-jardins': 3 };

  it('no seletor do computador', async () => {
    bellIs({ ...EMPTY_BELL, unreadByClinic });
    const { user } = renderApp('/app/inicio', { as: 'ana' });
    await user.click(
      await screen.findByRole('button', {
        name: 'Clínica Modelo, trocar de clínica. Outras clínicas têm avisos não lidos',
      }),
    );
    expect(await screen.findByText('1 aviso não lido')).toBeInTheDocument();
    expect(screen.getByText('3 avisos não lidos')).toBeInTheDocument();
  });

  it('sem avisos nas outras, o seletor não diz nada', async () => {
    bellIs({
      ...EMPTY_BELL,
      unreadByClinic: { 'clinica-modelo': 1 },
      unread: 1,
    });
    renderApp('/app/inicio', { as: 'ana' });
    await bellButton('Avisos, 1 não lido');
    expect(
      screen.getByRole('button', { name: 'Clínica Modelo, trocar de clínica' }),
    ).toBeVisible();
  });

  it('na lista do avatar, no celular', async () => {
    setViewportWidth(390);
    bellIs({ ...EMPTY_BELL, unreadByClinic });
    const { user } = renderApp('/app/inicio', { as: 'ana' });
    await user.click(screen.getByRole('button', { name: /^Sua conta/ }));
    await user.click(
      await screen.findByRole('button', { name: /^Trocar de clínica/ }),
    );
    expect(await screen.findByText('3 avisos não lidos')).toBeInTheDocument();
  });

  it('na escolha de clínica', async () => {
    bellIs({ ...EMPTY_BELL, unreadByClinic: { 'clinica-modelo': 2 } });
    renderApp('/escolher-clinica', { as: 'ana' });
    expect(await screen.findByText('2 avisos não lidos')).toBeVisible();
    expect(screen.getByText('Nenhum aviso novo')).toBeVisible();
  });
});
