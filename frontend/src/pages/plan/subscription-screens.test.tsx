import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { SessionView } from '@/lib/session/session-api';
import type { SubscriptionView } from '@/lib/subscription/subscription-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { ownershipView } from '@/test/ownership';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';
import {
  endOfDayIn,
  lockedView,
  sessionIn,
  subscriptionView,
  trialView,
} from '@/test/subscription';
import { teamView } from '@/test/team';

const HOME = '/app/inicio';
const PLAN = '/app/administracao/plano';
const TEAM = '/app/administracao/usuarios';
const OWNERSHIP = '/app/administracao/titularidade';
let view: SubscriptionView;
let calls: unknown[];

function answer(path: string, reply: () => SubscriptionView | Response) {
  server.use(
    http.post(apiUrl(path), async ({ request }) => {
      calls.push(await request.json());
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
const button = (name: string | RegExp) => screen.findByRole('button', { name });

beforeEach(() => {
  view = subscriptionView();
  calls = [];
  server.use(
    http.get(apiUrl('/subscription'), () => HttpResponse.json(view)),
    http.get(apiUrl('/team'), () => HttpResponse.json(teamView())),
    http.get(apiUrl('/ownership'), () => HttpResponse.json(ownershipView())),
  );
});

describe('o quadro no Início', () => {
  it('no fim do teste, dispensa e volta', async () => {
    view = trialView(3);
    answer('/subscription/trial-notice', () => ({
      ...view,
      isTrialNoticeDismissed: !view.isTrialNoticeDismissed,
    }));
    const { user } = renderApp(HOME, { session: sessionIn('TRIAL') });
    const title = 'Faltam 3 dias do seu teste grátis';
    const card = await screen.findByRole('region', { name: title });
    expect(
      within(card).getByRole('link', { name: 'Ver Meu plano' }),
    ).toHaveAttribute('href', PLAN);
    await user.click(
      within(card).getByRole('button', { name: /^Dispensar até/ }),
    );
    await user.click(await button('Mostrar o aviso'));
    expect(await screen.findByRole('region', { name: title })).toBeVisible();
    expect(calls).toEqual([{ dismissed: true }, { dismissed: false }]);
  });

  it('a falha ao dispensar deixa o quadro e avisa', async () => {
    view = trialView(1);
    answer('/subscription/trial-notice', () =>
      apiErrorResponse(500, 'INTERNAL_ERROR', 'Algo deu errado.'),
    );
    const { user } = renderApp(HOME, { session: sessionIn('TRIAL') });
    await user.click(await button(/^Dispensar até/));
    expect(
      await screen.findByText('Algo deu errado.', { selector: 'p' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Seu teste grátis acaba amanhã')).toBeVisible();
  });

  it('longe do fim do teste, só a tela', async () => {
    view = trialView(7);
    renderApp(HOME, { session: sessionIn('TRIAL') });
    expect(await screen.findByText('Para agir agora')).toBeVisible();
    expect(screen.queryByText(/teste grátis/)).toBeNull();
  });

  it('a falha ao carregar deixa tentar de novo', async () => {
    let failed = true;
    server.use(
      http.get(apiUrl('/subscription'), () =>
        failed
          ? apiErrorResponse(403, 'X', 'Não deu.')
          : HttpResponse.json(view),
      ),
    );
    view = lockedView();
    const { user } = renderApp(HOME, { session: sessionIn('READ_ONLY') });
    const retry = await button('Tentar de novo');
    failed = false;
    await user.click(retry);
    expect(
      await screen.findByRole('region', {
        name: 'A clínica está em somente leitura',
      }),
    ).toBeVisible();
    // O quadro já diz: sem a faixa.
    expect(screen.queryByText(/Dá para ver tudo, mas/)).toBeNull();
  });

  it('a cancelada ainda não exporta nem reativa', async () => {
    view = subscriptionView({
      situation: 'CANCELED',
      canceledAt: endOfDayIn(-2),
      purgeAt: endOfDayIn(88),
    });
    const { user } = renderApp(HOME, { session: sessionIn('CANCELED') });
    await user.click(await button('Exportar os dados'));
    expect(
      await screen.findAllByText('Ainda não disponível nesta versão.'),
    ).not.toHaveLength(0);
    expect(await button('Reativar a assinatura')).toBeVisible();
    expect(screen.getByText('Agora: faltam 88 dias')).toBeVisible();
  });

  it('a situação mudou por trás: a sessão é lida de novo', async () => {
    view = lockedView();
    onSession(sessionIn('READ_ONLY'));
    let reads = 0;
    server.use(
      http.get(apiUrl('/subscription'), async () => {
        reads += 1;
        // A segunda busca, já com a situação nova, não termina.
        if (reads > 1) await new Promise(() => undefined);
        return HttpResponse.json(view);
      }),
    );
    renderApp(HOME, { session: sessionIn('TRIAL') });
    await waitFor(() => expect(reads).toBe(2));
    expect(
      screen.getByRole('region', {
        name: 'A clínica está em somente leitura',
      }),
    ).toBeVisible();
    expect(screen.getByText('Para agir agora')).toBeVisible();
  });
});

describe('a clínica em somente leitura', () => {
  it('a equipe vê a faixa, sem o link do plano', async () => {
    renderApp(HOME, { session: sessionIn('READ_ONLY', 'fernanda') });
    expect(
      await screen.findByText(/^A Clínica Modelo está em somente leitura por/),
    ).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Ver Meu plano' })).toBeNull();
  });

  it('em Usuários, os botões explicam o cadeado', async () => {
    view = lockedView();
    const { user, path } = renderApp(TEAM, {
      session: sessionIn('READ_ONLY'),
    });
    const add = await button('Adicionar pessoa');
    expect(add).toHaveAttribute('aria-disabled', 'true');
    await user.click(add);
    const dialog = await screen.findByRole('dialog', {
      name: 'A clínica está em somente leitura',
    });
    expect(
      await within(dialog).findByText(/^O teste grátis acabou em 11\/12\./),
    ).toBeVisible();
    await user.click(within(dialog).getByText('Fechar'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(
      screen.getByRole('switch', { name: 'Exigir o 2FA: Donos' }),
    );
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('link', {
        name: 'Ver Meu plano',
      }),
    );
    expect(path()).toBe(PLAN);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a titularidade fica só para ver', async () => {
    view = lockedView();
    const { user } = renderApp(OWNERSHIP, { session: sessionIn('READ_ONLY') });
    const send = await button('Enviar o pedido');
    expect(screen.getByLabelText('Sua senha')).toBeDisabled();
    expect(screen.getByRole('radio', { name: /Rita Nunes/ })).toBeDisabled();
    await user.click(send);
    expect(await screen.findByRole('dialog')).toBeVisible();
  });

  it('a recusa da API com a tela velha põe a faixa e os cadeados', async () => {
    onSession(sessionIn('READ_ONLY'));
    server.use(
      http.post(apiUrl('/team/invites'), () =>
        apiErrorResponse(403, 'CLINIC_READ_ONLY', 'Só leitura.'),
      ),
      http.post(apiUrl('/ownership/requests'), () =>
        apiErrorResponse(403, 'CLINIC_READ_ONLY', 'Só leitura.'),
      ),
    );
    const { user } = renderApp(OWNERSHIP, { session: SESSIONS.ana });
    await user.click(await screen.findByRole('radio', { name: /Rita/ }));
    await user.type(screen.getByLabelText('Sua senha'), 'Modelo#2026');
    await user.click(await button('Enviar o pedido a Rita'));
    expect(await screen.findByText(/Dá para ver tudo, mas/)).toBeVisible();
    expect(await button('Enviar o pedido a Rita')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});

describe('Meu plano', () => {
  it('mostra as vagas, os valores e o que ainda vem', async () => {
    renderApp(PLAN, { as: 'ana' });
    expect(await screen.findByText('3 de 4 vagas em uso')).toBeVisible();
    expect(screen.getByText('Ana Lima (dono(a) que atende)')).toBeVisible();
    expect(
      screen.getByText('Marina Castro · convite pendente até 15/01'),
    ).toBeVisible();
    expect(screen.getByText(/3 vagas a mais/)).toBeVisible();
    expect(screen.getByText(/148,60/)).toBeVisible();
    for (const name of ['Já paguei', 'Aplicar cupom', 'Mais espaço']) {
      expect(await button(name)).toBeDisabled();
    }
  });

  it('aumenta as vagas, com a prévia', async () => {
    answer('/subscription/seats', () => ({ ...view, seats: 5 }));
    const { user } = renderApp(PLAN, { as: 'ana' });
    await user.click(await button('Mudar quantidade'));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('button', { name: 'Confirmar' }),
    ).toBeDisabled();
    await user.click(
      within(dialog).getByRole('button', { name: 'Uma vaga a mais' }),
    );
    expect(within(dialog).getByText(/171,50/)).toBeVisible();
    await user.click(
      within(dialog).getByRole('button', { name: 'Confirmar 5 vagas' }),
    );
    expect(await screen.findByText('3 de 5 vagas em uso')).toBeVisible();
    expect(calls).toEqual([{ seats: 5, currentSeats: 4, release: [] }]);
    expect(
      await screen.findByText('Pronto: agora são 5 vagas.', { selector: 'p' }),
    ).toBeInTheDocument();
  });

  it('abaixo do que está em uso, leva a Usuários', async () => {
    const { user } = renderApp(PLAN, { as: 'ana' });
    await user.click(await button('Mudar quantidade'));
    const field = await screen.findByLabelText('Vagas contratadas');
    await user.clear(field);
    expect(field).toHaveAccessibleDescription(/só com números/);
    await user.type(field, '2');
    expect(
      screen.getByRole('link', { name: 'Ir para Usuários' }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Confirmar' })).toBeDisabled();
  });

  it('em somente leitura, só diminui e pergunta quem perde a agenda', async () => {
    view = lockedView({ seats: 3 });
    let stale = true;
    answer('/subscription/seats', () => {
      if (stale) {
        stale = false;
        return apiErrorResponse(409, 'CONFLICT', 'A equipe mudou.');
      }
      return { ...view, seats: 2, seatHolders: view.seatHolders.slice(0, 2) };
    });
    const { user } = renderApp(PLAN, { session: sessionIn('READ_ONLY') });
    await user.click(await button('Diminuir vagas'));
    const confirm = await button('Diminuir para 2 vagas');
    expect(await button('Uma vaga a menos')).toBeEnabled();
    await user.click(confirm);
    expect(
      screen.getByText('Escolha quem perde a agenda: falta 1.'),
    ).toBeVisible();
    await user.click(screen.getByRole('checkbox', { name: /Marina Castro/ }));
    expect(screen.getByText('1 de 1 escolhida')).toBeVisible();
    expect(screen.getByRole('checkbox', { name: /Carla/ })).toBeDisabled();
    await user.click(confirm);
    expect(await screen.findByText('A equipe mudou.')).toBeVisible();
    await user.click(confirm);
    expect(await screen.findByText('2 de 2 vagas em uso')).toBeVisible();
    expect(calls[1]).toEqual({
      seats: 2,
      currentSeats: 3,
      release: [{ kind: 'invite', id: 'marina' }],
    });
  });

  it('quem não é titular só vê', async () => {
    renderApp(PLAN, {
      session: sessionIn('ACTIVE', 'ana', { isHolder: false }),
    });
    expect(
      await screen.findByText(/^Só quem é titular, Ana Lima, muda/),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Mudar quantidade' }),
    ).toBeNull();
  });

  it('na cancelada, as vagas são só para ver, e a recepção não abre', async () => {
    view = subscriptionView({ situation: 'CANCELED' });
    const { unmount } = renderApp(PLAN, { session: sessionIn('CANCELED') });
    expect(await screen.findByText('3 de 4 vagas em uso')).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /vagas|quantidade/ }),
    ).toBeNull();
    unmount();
    renderApp(PLAN, { as: 'fernanda' });
    expect(
      await screen.findByRole('heading', { name: 'Página não encontrada' }),
    ).toBeVisible();
  });
});

describe('a clínica bloqueada', () => {
  const blocked = (
    who: 'ana' | 'fernanda',
    holderName: string | null,
  ): SessionView => ({
    ...sessionIn('BLOCKED', who),
    pending: 'CLINIC_BLOCKED',
    blocked: { since: '2026-11-28T15:00:00.000Z', holderName },
  });

  it('quem é titular lê onde está o motivo e troca de clínica', async () => {
    const { user, path } = renderApp(HOME, {
      session: blocked('ana', 'Ana Lima'),
    });
    expect(
      await screen.findByRole('heading', {
        name: 'A Clínica Modelo está bloqueada',
      }),
    ).toBeVisible();
    expect(
      screen.getByText(/^Desde 28\/11, .*você, que é titular\.$/),
    ).toBeVisible();
    await user.click(screen.getByRole('link', { name: 'Trocar de clínica' }));
    await user.click(await button(/Clínica Modelo Jardins/));
    await waitFor(() => expect(path()).toBe(HOME));
  });

  it('a equipe lê a quem perguntar, e sai', async () => {
    const { user, path } = renderApp(HOME, {
      session: blocked('fernanda', 'Ana Lima'),
    });
    expect(
      await screen.findByText(/para quem é titular, Ana Lima\.$/),
    ).toBeVisible();
    expect(
      screen.queryByRole('link', { name: 'Trocar de clínica' }),
    ).toBeNull();
    await user.click(await button('Sair'));
    await waitFor(() => expect(path()).toBe('/entrar'));
  });

  it('bloqueada com o sistema aberto: a pessoa sai na hora', async () => {
    onSession(blocked('ana', null));
    server.use(
      http.get(apiUrl('/subscription'), () =>
        apiErrorResponse(403, 'CLINIC_BLOCKED', 'Bloqueada.'),
      ),
    );
    const { path } = renderApp(PLAN, { as: 'ana' });
    await waitFor(() => expect(path()).toBe('/clinica-bloqueada'));
  });

  it('sem o bloqueio, o endereço leva ao Início', async () => {
    const { path } = renderApp('/clinica-bloqueada', { as: 'fernanda' });
    await waitFor(() => expect(path()).toBe(HOME));
  });
});
