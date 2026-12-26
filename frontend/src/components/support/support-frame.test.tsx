import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { clinicDetail } from '@/test/platform';
import { recordCalls } from '@/test/record-calls';
import { myProfessional } from '@/test/professionals';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';
import {
  pastAccess,
  stubResizeObserver,
  supportView,
  viewedSession,
} from '@/test/support';
import { subscriptionView } from '@/test/subscription';
import { teamView } from '@/test/team';
import { setViewportWidth } from '@/test/viewport';

const PEOPLE = [
  { id: 'ana', name: 'Ana Lima', role: 'OWNER', isHolder: true },
  { id: 'paulo', name: 'Paulo Andrade', role: 'OWNER', isHolder: false },
  { id: 'fernanda', name: 'Fernanda Lopes', role: 'RECEPTION' },
].map((person) => ({
  isHolder: false,
  lastAccessAt: null,
  isViewed: person.id === 'ana',
  ...person,
}));

let api: ReturnType<typeof recordCalls>;

beforeEach(() => {
  setViewportWidth(1440);
  stubResizeObserver();
  api = recordCalls();
  server.use(
    http.get(apiUrl('/support-access/people'), () => HttpResponse.json(PEOPLE)),
    http.get(apiUrl('/platform/clinics/:id'), () =>
      HttpResponse.json(clinicDetail()),
    ),
    http.get(apiUrl('/platform/clinics/:id/support-access'), () =>
      HttpResponse.json({ items: [pastAccess()], total: 1 }),
    ),
    http.get(apiUrl('/subscription'), () =>
      HttpResponse.json(subscriptionView()),
    ),
    http.get(apiUrl('/team'), () => HttpResponse.json(teamView())),
  );
});
afterEach(() => vi.unstubAllGlobals());

const bar = async () =>
  within(await screen.findByRole('region', { name: 'Acesso de suporte' }));

describe('a faixa do acesso de suporte', () => {
  it('não aparece para quem é da clínica', async () => {
    renderApp('/app/inicio', { as: 'ana' });
    await screen.findByRole('heading', { level: 1 });
    expect(
      screen.queryByRole('region', { name: 'Acesso de suporte' }),
    ).toBeNull();
  });

  it('libera com a senha e volta para só leitura', async () => {
    api.answer('post', '/support-access/unlock', () =>
      viewedSession('ana', { unlockedSecondsLeft: 300, wasUnlocked: true }),
    );
    api.answer('post', '/support-access/lock', () => viewedSession('ana'));
    const { user } = renderApp('/app/inicio', { session: viewedSession() });
    const region = await bar();
    expect(region.getByText(/você está vendo como Ana Lima/)).toBeVisible();
    expect(region.getByText('12 min restantes')).toBeVisible();
    await user.click(
      region.getByRole('button', { name: 'Liberar alterações' }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(
      dialog.getByRole('button', { name: 'Liberar por 5 minutos' }),
    );
    expect(
      await dialog.findByText('Digite a sua senha para liberar.'),
    ).toBeVisible();
    await user.type(
      dialog.getByLabelText('Sua senha, para confirmar'),
      'Modelo#2026',
    );
    await user.click(
      dialog.getByRole('button', { name: 'Liberar por 5 minutos' }),
    );
    await user.click(
      await region.findByRole('button', { name: 'Voltar para só leitura' }),
    );
    expect(
      await region.findByRole('button', { name: 'Liberar alterações' }),
    ).toBeVisible();
    expect(api.calls.map(({ body }) => body)).toEqual([
      { password: 'Modelo#2026' },
      null,
    ]);
  });

  it('não oferece liberar numa clínica que não se altera', async () => {
    renderApp('/app/inicio', {
      session: viewedSession('ana', { canUnlock: false }),
    });
    const region = await bar();
    expect(
      region.queryByRole('button', { name: 'Liberar alterações' }),
    ).toBeNull();
  });

  it('troca a pessoa, e a mesma pessoa não muda nada', async () => {
    api.answer('post', '/support-access/switch', () =>
      viewedSession('fernanda'),
    );
    const { user } = renderApp('/app/administracao/plano', {
      session: viewedSession(),
    });
    const region = await bar();
    await user.click(region.getByRole('button', { name: 'Trocar usuário' }));
    await user.click(
      await screen.findByRole('button', { name: 'Continuar como Ana Lima' }),
    );
    expect((await screen.findAllByText('Nada mudou.')).length).toBeGreaterThan(
      0,
    );
    expect(api.calls).toEqual([]);
    await user.click(region.getByRole('button', { name: 'Trocar usuário' }));
    await user.click(
      await screen.findByRole('radio', { name: /Fernanda Lopes/ }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Ver como Fernanda Lopes' }),
    );
    expect(
      await screen.findByText(/você está vendo como Fernanda Lopes/),
    ).toBeVisible();
    expect(api.calls[0].body).toEqual({ memberId: 'fernanda' });
  });

  it('"Sair" encerra e volta à página da clínica', async () => {
    api.answer('post', '/support-access/end', () => SESSIONS.bruno);
    const { user, path } = renderApp('/app/inicio', {
      session: viewedSession(),
    });
    const region = await bar();
    await user.click(region.getByRole('button', { name: 'Encerrar' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(
      await dialog.findByText(
        /^Os donos, Ana Lima e Paulo Andrade, recebem o aviso/,
      ),
    ).toBeVisible();
    await user.click(
      dialog.getByRole('button', { name: 'Encerrar e voltar à clínica' }),
    );
    await waitFor(() =>
      expect(path()).toBe('/plataforma/clinicas/clinica-modelo'),
    );
  });

  it('com o tempo esgotado, só renova ou encerra', async () => {
    api.answer('post', '/support-access/renew', () => viewedSession());
    const { user } = renderApp('/app/inicio', {
      session: viewedSession(
        'ana',
        { secondsLeft: 0, renewSecondsLeft: 200 },
        { pending: 'SUPPORT_TIME_UP' },
      ),
    });
    expect(await screen.findByText('O tempo do acesso acabou')).toBeVisible();
    await user.keyboard('{Escape}');
    expect(screen.getByText('O tempo do acesso acabou')).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: 'Renovar por 15 minutos' }),
    );
    expect(await (await bar()).findByText('12 min restantes')).toBeVisible();
  });

  it('a falha ao encerrar mostra o aviso e fica na tela', async () => {
    api.answer('post', '/support-access/end', () =>
      apiErrorResponse(500, 'INTERNAL_ERROR', 'Algo deu errado.'),
    );
    server.use(
      http.get(apiUrl('/auth/session'), () =>
        HttpResponse.json(viewedSession()),
      ),
    );
    const { user, path } = renderApp('/app/inicio', {
      session: viewedSession(),
    });
    await user.click((await bar()).getByRole('button', { name: 'Encerrar' }));
    await user.click(
      await screen.findByRole('button', {
        name: 'Encerrar e voltar à clínica',
      }),
    );
    expect(await screen.findByText('OK')).toBeInTheDocument();
    expect(path()).toBe('/app/inicio');
  });

  it('no celular, as outras ações ficam em "Mais"', async () => {
    setViewportWidth(390);
    const { user } = renderApp('/app/inicio', { session: viewedSession() });
    const region = await bar();
    expect(region.getByText('Vendo como Ana Lima')).toBeVisible();
    expect(region.queryByRole('button', { name: 'Encerrar' })).toBeNull();
    await user.click(region.getByRole('button', { name: 'Mais' }));
    await user.click(await screen.findByRole('button', { name: 'Encerrar' }));
    expect(
      await screen.findByText('Encerrar o acesso de suporte?'),
    ).toBeVisible();
  });
});

describe('o fim sem um clique', () => {
  it.each([
    ['MEMBER_GONE', /Ana Lima não está mais ativo\(a\) nesta clínica/],
    ['EXPIRED', /o tempo acabou/],
    ['REPLACED', /você abriu outro em outro aparelho/],
    ['MANUAL', /^O acesso de suporte terminou\.$/],
  ] as const)('%s volta à clínica e diz o motivo', async (because, text) => {
    api.answer('post', '/support-access/end', () => SESSIONS.bruno);
    const { path } = renderApp('/app/inicio', {
      session: {
        ...SESSIONS.bruno,
        pending: 'SUPPORT_ENDED',
        supportEnded: {
          clinicId: 'clinica-modelo',
          clinicName: 'Clínica Modelo',
          viewedAsName: 'Ana Lima',
          because,
        },
      },
    });
    expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
    await waitFor(() =>
      expect(path()).toBe('/plataforma/clinicas/clinica-modelo'),
    );
  });
});

describe('o que fica fechado', () => {
  const unlocked = supportView({ unlockedSecondsLeft: 300, wasUnlocked: true });

  it('o Meu perfil não mostra a conta', async () => {
    server.use(
      http.get(apiUrl('/my-professional'), () =>
        HttpResponse.json(myProfessional()),
      ),
    );
    renderApp('/app/meu-perfil/senha', {
      session: viewedSession('ana', unlocked),
    });
    expect(await screen.findByText(/^Fechado no suporte\./)).toBeVisible();
    expect(screen.queryByLabelText('Senha atual')).toBeNull();
  });

  it('as vagas não mudam nem com as alterações liberadas', async () => {
    const { user } = renderApp('/app/administracao/plano', {
      session: viewedSession('ana', unlocked),
    });
    await user.click(
      await screen.findByRole('button', { name: /^Mudar quantidade/ }),
    );
    expect(
      (await screen.findAllByText(/sempre fechado no acesso de suporte/))
        .length,
    ).toBeGreaterThan(0);
    expect(screen.queryByRole('dialog', { name: /vagas/i })).toBeNull();
  });

  it('quem atende não vê os valores', async () => {
    server.use(
      http.get(apiUrl('/subscription'), () =>
        HttpResponse.json(
          subscriptionView({ baseCents: null, seatCents: null }),
        ),
      ),
    );
    renderApp('/app/administracao/plano', {
      session: viewedSession('ana', { staffRole: 'ATTENDANT' }),
    });
    expect(
      await screen.findByText('Os valores ficam com o super admin.'),
    ).toBeVisible();
    expect(screen.queryByText(/R\$/)).toBeNull();
  });

  it('em Usuários, convidar abre e o que mexe em senha não', async () => {
    const { user } = renderApp('/app/administracao/usuarios', {
      session: viewedSession('ana', unlocked),
    });
    const [temp] = await screen.findAllByRole('button', {
      name: /Definir outra senha/,
    });
    await user.click(temp);
    expect(
      (await screen.findAllByText(/^Senha, 2FA, exportação e anonimização/))
        .length,
    ).toBeGreaterThan(0);
    await user.click(
      screen.getAllByRole('button', { name: /^Editar.*Carla Souza/ })[0],
    );
    expect(await screen.findByLabelText(/E-mail de acesso/)).toBeDisabled();
  });
});
