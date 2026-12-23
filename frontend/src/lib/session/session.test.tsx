import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import { api } from '@/lib/api/client';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';
import type { SessionView } from './session-api';
import { SESSION_SIGNAL_KEY } from './session-provider';
import {
  hasSignedInMark,
  rememberKeepSignedIn,
  setSignedInMark,
} from './signed-in-mark';

const ENDED = 'A sua sessão terminou. Entre de novo.';

const unauthorized = () =>
  apiErrorResponse(401, 'UNAUTHORIZED', 'Entre para continuar.');

/** O que a API responde a quem pergunta pela sessão. */
const serveSession = (view: SessionView | null) =>
  server.use(
    http.get(apiUrl('/auth/session'), () =>
      view ? HttpResponse.json(view) : unauthorized(),
    ),
    http.post(apiUrl('/auth/refresh'), unauthorized),
  );

/** Um pedido qualquer de uma tela, recusado porque a sessão acabou. */
async function endSession() {
  server.use(
    http.get(apiUrl('/dados'), () =>
      apiErrorResponse(401, 'SESSION_ENDED', 'A sua sessão terminou.'),
    ),
  );
  await act(async () => {
    await api.get('/dados').catch(() => undefined);
  });
}

const serveLogin = (session: SessionView) =>
  server.use(
    http.post(apiUrl('/auth/login'), () =>
      HttpResponse.json({ status: 'SIGNED_IN', session }),
    ),
  );

async function login(user: ReturnType<typeof renderApp>['user']) {
  await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
  await user.type(screen.getByLabelText('Senha'), 'Modelo#2026');
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
}

const otherTab = () =>
  act(() => {
    window.localStorage.setItem(SESSION_SIGNAL_KEY, crypto.randomUUID());
    window.dispatchEvent(
      new StorageEvent('storage', { key: SESSION_SIGNAL_KEY }),
    );
  });

afterEach(() => vi.restoreAllMocks());

describe('ao abrir a página', () => {
  it('quem tem sessão fica na tela pedida', async () => {
    serveSession(SESSIONS.ana);
    const { path } = renderApp('/app/vendas', { session: undefined });
    expect(
      await screen.findByRole('heading', { name: 'Vendas' }),
    ).toBeVisible();
    expect(path()).toBe('/app/vendas');
  });

  it('quem não tem vai ao login, sem o aviso de sessão terminada', async () => {
    serveSession(null);
    const { path } = renderApp('/app/vendas', { session: undefined });
    expect(
      await screen.findByRole('heading', { name: 'Entrar' }),
    ).toBeVisible();
    expect(path()).toBe('/entrar');
    expect(screen.queryByText(ENDED)).toBeNull();
  });

  it.each(['/entrar', '/app/vendas', '/nao-existe'])(
    'com a API fora e ninguém conectado, %s abre o login',
    async (address) => {
      const down = () => HttpResponse.error();
      server.use(
        http.get(apiUrl('/auth/session'), down),
        http.post(apiUrl('/auth/login'), down),
      );
      const { user, path } = renderApp(address, { session: undefined });
      await screen.findByRole('heading', { name: 'Entrar' });
      expect(path()).toBe('/entrar');
      await login(user);
      expect(
        await screen.findByText(/^Sem conexão com o servidor/),
      ).toBeVisible();
    },
  );

  it('o login aparece antes da resposta, e entrar espera por ela', async () => {
    let answer = () => {};
    const waiting = new Promise<void>((resolve) => (answer = resolve));
    const order: string[] = [];
    server.use(
      http.get(apiUrl('/auth/session'), async () => {
        await waiting;
        order.push('abertura');
        return unauthorized();
      }),
      http.post(apiUrl('/auth/refresh'), unauthorized),
      http.post(apiUrl('/auth/login'), () => {
        order.push('login');
        return HttpResponse.json({
          status: 'SIGNED_IN',
          session: SESSIONS.ana,
        });
      }),
    );
    const { user, path } = renderApp('/entrar', { session: undefined });
    await login(user);
    expect(order).toEqual([]);
    answer();
    await waitFor(() => expect(path()).toBe('/app/inicio'));
    expect(order).toEqual(['abertura', 'login']);
    expect(screen.queryByText(ENDED)).toBeNull();
  });

  it('sem a marca, quem ainda tem sessão entra mesmo assim', async () => {
    serveSession(SESSIONS.ana);
    const { path } = renderApp('/entrar', { session: undefined });
    await waitFor(() => expect(path()).toBe('/app/inicio'));
    expect(hasSignedInMark()).toBe(true);
  });

  it('a marca acompanha a entrada e a saída', async () => {
    renderApp('/app/vendas', { as: 'ana' });
    expect(hasSignedInMark()).toBe(true);
    await endSession();
    expect(hasSignedInMark()).toBe(false);
  });

  it('a marca dura 7 dias só com "Manter conectado"', () => {
    const write = vi.spyOn(document, 'cookie', 'set');
    rememberKeepSignedIn(true);
    setSignedInMark(true);
    expect(write.mock.lastCall?.[0]).toContain('Max-Age=604800');
    rememberKeepSignedIn(false);
    setSignedInMark(true);
    expect(write.mock.lastCall?.[0]).not.toContain('Max-Age');
  });

  it('com a API fora, quem estava conectado vê o erro e tenta de novo', async () => {
    setSignedInMark(true);
    server.use(http.get(apiUrl('/auth/session'), () => HttpResponse.error()));
    const { user } = renderApp('/app/vendas', { session: undefined });
    const retry = await screen.findByRole('button', { name: 'Tentar de novo' });
    serveSession(SESSIONS.ana);
    await user.click(retry);
    expect(
      await screen.findByRole('heading', { name: 'Vendas' }),
    ).toBeVisible();
  });

  it.each([
    ['CHANGE_PASSWORD', '/trocar-senha'],
    ['CHOOSE_CLINIC', '/escolher-clinica'],
  ] as const)('com o passo %s pendente, só abre %s', (pending, target) => {
    const session = { ...SESSIONS.ana, pending };
    expect(renderApp('/app/vendas', { session }).path()).toBe(target);
  });
});

describe('a sessão termina com o sistema aberto', () => {
  it('avisa e, com a mesma pessoa e clínica, volta à tela', async () => {
    const { user, path } = renderApp('/app/vendas?aba=2', { as: 'ana' });
    await endSession();
    expect(path()).toBe('/entrar');
    expect(screen.getByText(ENDED)).toBeVisible();

    serveLogin(SESSIONS.ana);
    await login(user);
    await waitFor(() => expect(path()).toBe('/app/vendas'));
  });

  it('num clique, o aviso aparece uma vez só', async () => {
    server.use(
      http.post(apiUrl('/auth/clinic'), () =>
        apiErrorResponse(401, 'SESSION_ENDED', ENDED),
      ),
    );
    const { user, path } = renderApp('/app/vendas', { as: 'ana' });
    await user.click(
      screen.getByRole('button', { name: 'Clínica Modelo, trocar de clínica' }),
    );
    await user.click(await screen.findByRole('button', { name: /Jardins/ }));
    await waitFor(() => expect(path()).toBe('/entrar'));
    expect(await screen.findAllByText(ENDED)).toHaveLength(1);
  });

  it('outra pessoa vai para o Início dela', async () => {
    const { user, path } = renderApp('/app/vendas', { as: 'ana' });
    await endSession();
    serveLogin(SESSIONS.fernanda);
    await login(user);
    await waitFor(() => expect(path()).toBe('/app/inicio'));
  });

  it('a mesma pessoa em outra clínica vai para o Início', async () => {
    const { user, path } = renderApp('/app/vendas', { as: 'ana' });
    await endSession();
    serveLogin({
      ...SESSIONS.ana,
      activeClinicId: null,
      pending: 'CHOOSE_CLINIC',
    });
    await login(user);
    await waitFor(() => expect(path()).toBe('/escolher-clinica'));
    await user.click(await screen.findByRole('button', { name: /Jardins/ }));
    await waitFor(() => expect(path()).toBe('/app/inicio'));
  });

  it('depois de voltar, sair não repete o aviso', async () => {
    const { user, path } = renderApp('/app/vendas', { as: 'ana' });
    await endSession();
    serveLogin(SESSIONS.ana);
    await login(user);
    await user.click(
      await screen.findByRole('button', { name: 'Sua conta, Ana Lima' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Sair' }));
    await waitFor(() => expect(path()).toBe('/entrar'));
    expect(screen.queryByText(ENDED)).toBeNull();
  });
});

describe('duas abas', () => {
  const [, jardins] = SESSIONS.ana.clinics;

  it('acompanha a clínica trocada na outra', async () => {
    const { path } = renderApp('/app/vendas', { as: 'ana' });
    serveSession({ ...SESSIONS.ana, activeClinicId: jardins.id });
    otherTab();
    expect(
      await screen.findByText(
        'Você trocou para a Clínica Modelo Jardins em outra aba.',
      ),
    ).toBeVisible();
    expect(path()).toBe('/app/inicio');
  });

  it('escondida, espera a pessoa voltar a ela', async () => {
    const { path } = renderApp('/app/vendas', { as: 'ana' });
    serveSession({ ...SESSIONS.ana, activeClinicId: jardins.id });
    const visibility = vi
      .spyOn(document, 'visibilityState', 'get')
      .mockReturnValue('hidden');
    otherTab();
    expect(path()).toBe('/app/vendas');

    visibility.mockReturnValue('visible');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(path()).toBe('/app/inicio'));
  });

  it('quem saiu na outra sai desta', async () => {
    const { path } = renderApp('/app/vendas', { as: 'ana' });
    serveSession(null);
    otherTab();
    await waitFor(() => expect(path()).toBe('/entrar'));
  });

  it('se outra pessoa entrou na outra, abre o Início dela', async () => {
    const { path } = renderApp('/app/vendas', { as: 'ana' });
    serveSession(SESSIONS.fernanda);
    otherTab();
    expect(
      await screen.findByRole('button', { name: 'Sua conta, Fernanda Lopes' }),
    ).toBeVisible();
    await waitFor(() => expect(path()).toBe('/app/inicio'));
  });

  it('o login aberto entra sozinho quando a outra entra', async () => {
    const { path } = renderApp('/entrar');
    serveSession(SESSIONS.bruno);
    otherTab();
    await waitFor(() => expect(path()).toBe('/plataforma/visao-geral'));
  });
});
