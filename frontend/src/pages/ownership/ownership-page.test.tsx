import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { OwnershipView } from '@/lib/ownership/ownership-api';
import type { SessionView } from '@/lib/session/session-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { ownershipView, receivedRequest, sentRequest } from '@/test/ownership';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';

const PATH = '/app/administracao/titularidade';
let view: OwnershipView;
let calls: { path: string; body: unknown }[];

/** Paulo é dono sem ser titular. */
const paulo = (isHolder = false): SessionView => ({
  ...SESSIONS.ana,
  user: { ...SESSIONS.ana.user, id: 'paulo', name: 'Paulo Andrade' },
  clinics: [{ ...SESSIONS.ana.clinics[0], isHolder, alsoAttends: false }],
});

function answer(path: string, reply: () => OwnershipView | Response) {
  server.use(
    http.post(apiUrl(path), async ({ request }) => {
      const text = await request.text();
      calls.push({ path, body: text ? (JSON.parse(text) as unknown) : null });
      const next = reply();
      if (next instanceof Response) return next;
      view = next;
      return HttpResponse.json(next);
    }),
  );
}

const onSession = (session: SessionView) =>
  server.use(
    http.get(apiUrl('/auth/session'), () => HttpResponse.json(session)),
  );

beforeEach(() => {
  view = ownershipView();
  calls = [];
  server.use(http.get(apiUrl('/ownership'), () => HttpResponse.json(view)));
});

const open = (session: SessionView = SESSIONS.ana) =>
  renderApp(PATH, { session });
const button = (name: string) => screen.getByRole('button', { name });

describe('passar a titularidade', () => {
  it('pede a escolha e a senha, envia e mostra o pedido aberto', async () => {
    answer('/ownership/requests', sentRequest);
    const { user } = open();
    await user.click(
      await screen.findByRole('button', { name: 'Enviar o pedido' }),
    );
    expect(
      await screen.findByText('Escolha para quem passar a titularidade.'),
    ).toBeVisible();
    expect(
      screen.getByText('Digite a sua senha para confirmar.'),
    ).toBeVisible();

    await user.click(screen.getByRole('radio', { name: /Rita Nunes/ }));
    expect(screen.queryByText(/está sem 2FA/)).toBeNull();
    await user.click(screen.getByRole('radio', { name: /Paulo Andrade/ }));
    expect(screen.getByText(/^Paulo Andrade está sem 2FA/)).toBeVisible();

    await user.type(screen.getByLabelText('Sua senha'), 'Modelo#2026');
    await user.click(button('Enviar o pedido a Paulo'));
    const title = await screen.findByRole('heading', {
      name: 'Aguardando o aceite de Paulo',
    });
    await waitFor(() => expect(title).toHaveFocus());
    expect(calls).toEqual([
      {
        path: '/ownership/requests',
        body: { memberId: 'paulo', password: 'Modelo#2026' },
      },
    ]);
    expect(
      screen.getByText('Pedido enviado a Paulo por e-mail e no sino.'),
    ).toBeVisible();
    expect(screen.getByText('Pedido aberto para Paulo')).toBeVisible();
  });

  it('a senha errada fica no campo, e o limite em cima', async () => {
    answer('/ownership/requests', () =>
      apiErrorResponse(400, 'INVALID_PASSWORD', 'x'),
    );
    const { user } = open();
    await user.click(await screen.findByRole('radio', { name: /Rita/ }));
    await user.type(screen.getByLabelText('Sua senha'), 'errada');
    await user.click(button('Enviar o pedido a Rita'));
    expect(await screen.findByText('Senha incorreta.')).toBeVisible();

    answer('/ownership/requests', () =>
      apiErrorResponse(429, 'RATE_LIMITED', 'Espere um pouco.'),
    );
    await user.click(button('Enviar o pedido a Rita'));
    expect(await screen.findByText('Espere um pouco.')).toBeVisible();
    expect(screen.getByLabelText('Sua senha')).toHaveValue('errada');
  });

  it('sem outro dono, leva a Usuários', async () => {
    view = ownershipView({ owners: [] });
    open();
    expect(
      await screen.findByText(/Ainda não há outro dono na clínica/),
    ).toBeVisible();
    expect(screen.queryByLabelText('Sua senha')).toBeNull();
    expect(
      screen.getByRole('link', { name: /convide essa pessoa/ }),
    ).toHaveAttribute('href', '/app/administracao/usuarios');
  });

  it('com um dono só, ele já vem escolhido', async () => {
    view = ownershipView({ owners: [ownershipView().owners[0]] });
    open();
    expect(await screen.findByRole('radio')).toBeChecked();
  });
});

describe('o pedido enviado', () => {
  it('cancela direto no clique', async () => {
    view = sentRequest();
    answer('/ownership/requests/pedido/cancel', () => ownershipView());
    const { user } = open();
    await user.click(
      await screen.findByRole('button', { name: 'Cancelar o pedido' }),
    );
    expect(
      await screen.findByText(
        'Pedido cancelado. Você continua titular, e Paulo recebe o aviso.',
      ),
    ).toBeVisible();
    expect(
      screen.getByRole('heading', { name: 'Passar a titularidade' }),
    ).toBeVisible();
  });

  it('já respondido por outra pessoa, avisa e atualiza a tela', async () => {
    view = sentRequest();
    answer('/ownership/requests/pedido/cancel', () => {
      view = ownershipView();
      return apiErrorResponse(
        409,
        'CONFLICT',
        'Este pedido não está mais aberto.',
      );
    });
    const { user } = open();
    await user.click(
      await screen.findByRole('button', { name: 'Cancelar o pedido' }),
    );
    expect(
      await screen.findByText('Este pedido não está mais aberto.', {
        selector: 'p',
      }),
    ).toBeVisible();
    expect(
      await screen.findByRole('heading', { name: 'Passar a titularidade' }),
    ).toBeVisible();
  });
});

describe('o pedido recebido', () => {
  it('aceita com a senha e vira titular', async () => {
    view = receivedRequest();
    answer('/ownership/requests/pedido/accept', () => ownershipView());
    onSession(paulo(true));
    const { user } = open(paulo());
    await user.click(
      await screen.findByRole('button', { name: 'Aceitar a titularidade' }),
    );
    expect(
      await screen.findByText('Digite a sua senha para confirmar.'),
    ).toBeVisible();
    await user.type(screen.getByLabelText('Sua senha'), 'Modelo#2026');
    await user.click(button('Aceitar a titularidade'));
    expect(
      await screen.findByRole('heading', { name: 'Passar a titularidade' }),
    ).toBeVisible();
    expect(calls).toEqual([
      {
        path: '/ownership/requests/pedido/accept',
        body: { password: 'Modelo#2026' },
      },
    ]);
  });

  it('recusa só depois da pergunta, sem senha', async () => {
    view = receivedRequest();
    answer('/ownership/requests/pedido/decline', () => ({
      ...receivedRequest(),
      request: null,
    }));
    const { user } = open(paulo());
    await user.click(await screen.findByRole('button', { name: 'Recusar' }));
    let dialog = within(
      await screen.findByRole('alertdialog', {
        name: 'Recusar a titularidade?',
      }),
    );
    expect(
      dialog.getByText('Ana Lima continua titular e recebe um aviso.'),
    ).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Cancelar' }));
    expect(calls).toEqual([]);

    await user.click(button('Recusar'));
    dialog = within(await screen.findByRole('alertdialog'));
    await user.click(dialog.getByRole('button', { name: 'Recusar' }));
    expect(
      await screen.findByText('Só quem é titular passa a titularidade.'),
    ).toBeVisible();
    expect(calls).toHaveLength(1);
  });
});

describe('quem vê a tela', () => {
  it('quem passou vê para quem foi, até a próxima', async () => {
    view = {
      ...receivedRequest(),
      holder: {
        name: 'Paulo Andrade',
        photo: null,
        isMe: false,
        alsoAttends: false,
        since: new Date().toISOString(),
      },
      request: null,
      passedTo: { name: 'Paulo Andrade', at: new Date().toISOString() },
    };
    open({
      ...SESSIONS.ana,
      clinics: [{ ...SESSIONS.ana.clinics[0], isHolder: false }],
    });
    expect(
      await screen.findByRole('heading', { name: 'Pronto: Paulo é titular' }),
    ).toBeVisible();
    expect(screen.getByText('Aceito hoje')).toBeVisible();
    expect(screen.getByText(/titular desde hoje, \d\d\//)).toBeVisible();
    expect(screen.getByText(/e com a sua agenda/)).toBeVisible();
  });

  it('a recepção não tem esta tela', () => {
    renderApp(PATH, { as: 'fernanda' });
    expect(screen.queryByText(/responde pela assinatura/)).toBeNull();
  });

  it('com erro, dá para tentar de novo', async () => {
    let fail = true;
    server.use(
      http.get(apiUrl('/ownership'), () =>
        fail
          ? apiErrorResponse(500, 'INTERNAL_ERROR', 'x')
          : HttpResponse.json(view),
      ),
    );
    const { user } = open();
    const retry = await screen.findByRole(
      'button',
      { name: /Tentar de novo/ },
      { timeout: 4000 },
    );
    fail = false;
    await user.click(retry);
    expect(
      await screen.findByRole('heading', { name: 'Passar a titularidade' }),
    ).toBeVisible();
  });
});
