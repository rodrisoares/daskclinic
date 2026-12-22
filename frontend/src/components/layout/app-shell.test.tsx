import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';
import type { SessionName } from '@/test/sessions';
import { setViewportWidth } from '@/test/viewport';

const nav = () => screen.getByRole('navigation', { name: 'Menu principal' });
const inNav = () => within(nav());

/** Aceita as preferências e guarda o que foi mandado. */
function onPreferences() {
  const saved: unknown[] = [];
  server.use(
    http.patch(apiUrl('/account/preferences'), async ({ request }) => {
      saved.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return saved;
}

const withSidebar = (name: SessionName, sidebarCollapsed: boolean) => ({
  ...SESSIONS[name],
  user: { ...SESSIONS[name].user, sidebarCollapsed },
});

describe('menu lateral aberto', () => {
  it('marca a tela atual e navega', async () => {
    const { user, path } = renderApp('/app/inicio', { as: 'ana' });

    expect(inNav().getByRole('link', { name: 'Início' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await user.click(inNav().getByRole('link', { name: 'Vendas' }));

    expect(path()).toBe('/app/vendas');
    expect(inNav().getByRole('link', { name: 'Vendas' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(inNav().getByRole('link', { name: 'Início' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('o grupo abre e fecha as áreas sem trocar de tela', async () => {
    const { user, path } = renderApp('/app/inicio', { as: 'ana' });
    const group = inNav().getByRole('button', { name: 'Administração' });
    expect(group).toHaveAttribute('aria-expanded', 'false');
    expect(inNav().queryByRole('link', { name: 'Auditoria' })).toBeNull();

    await user.click(group);

    expect(path()).toBe('/app/inicio');
    expect(inNav().getByRole('link', { name: 'Auditoria' })).toBeVisible();
    await user.click(group);
    expect(inNav().queryByRole('link', { name: 'Auditoria' })).toBeNull();
  });

  it('numa área do grupo, a lista já vem aberta', () => {
    renderApp('/app/configuracoes/metas', { as: 'ana' });
    expect(inNav().getByRole('link', { name: 'Metas' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('rola a lista até a tela atual, para a janela baixa', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    renderApp('/app/configuracoes/parametros', { as: 'ana' });
    const [area] = scroll.mock.contexts;
    expect(area).toBe(
      inNav().getByRole('link', { name: 'Parâmetros e avisos' }),
    );
  });

  it('"Ajuda e suporte" abre a lista ao lado, e o Esc devolve o foco', async () => {
    const { user } = renderApp('/app/inicio', { as: 'fernanda' });
    const help = inNav().getByRole('button', { name: 'Ajuda e suporte' });

    await user.click(help);
    const panel = await screen.findByRole('dialog', {
      name: 'Ajuda e suporte',
    });
    expect(within(panel).getAllByRole('link')).toHaveLength(5);

    await user.keyboard('{Escape}');
    await waitFor(() => expect(panel).not.toBeInTheDocument());
    expect(help).toHaveFocus();
  });

  it('a equipe da plataforma não tem "Ajuda e suporte"', () => {
    renderApp('/plataforma/chamados', { as: 'julia' });
    expect(screen.queryByText('Ajuda e suporte')).toBeNull();
    expect(screen.getByText('DaskClinic · Plataforma')).toBeInTheDocument();
  });
});

describe('menu lateral recolhido', () => {
  it('recolhe, leva o foco junto e guarda a escolha na conta', async () => {
    const saved = onPreferences();
    const { user } = renderApp('/app/inicio', { as: 'ana' });

    await user.click(inNav().getByRole('button', { name: 'Recolher menu' }));
    expect(inNav().getByRole('button', { name: 'Abrir menu' })).toHaveFocus();
    await waitFor(() => expect(saved).toEqual([{ sidebarCollapsed: true }]));
    await user.click(inNav().getByRole('link', { name: 'Vendas' }));
    expect(inNav().getByRole('button', { name: 'Abrir menu' })).toBeVisible();
  });

  it('a escolha da conta vale mais que a largura', () => {
    setViewportWidth(800);
    renderApp('/app/inicio', { session: withSidebar('ana', false) });
    expect(
      inNav().getByRole('button', { name: 'Recolher menu' }),
    ).toBeVisible();
  });

  it('se a API não guarda, volta e avisa', async () => {
    server.use(
      http.patch(apiUrl('/account/preferences'), () =>
        apiErrorResponse(500, 'INTERNAL_ERROR', 'Não deu para guardar.'),
      ),
    );
    const { user } = renderApp('/app/inicio', { as: 'ana' });
    await user.click(inNav().getByRole('button', { name: 'Recolher menu' }));
    expect(
      await screen.findByText('Não deu para guardar.', { selector: 'p' }),
    ).toBeVisible();
    expect(
      inNav().getByRole('button', { name: 'Recolher menu' }),
    ).toBeVisible();
  });

  it('o ícone do grupo abre a lista flutuante, que fecha ao escolher', async () => {
    const { user, path } = renderApp('/plataforma/visao-geral', {
      session: withSidebar('bruno', true),
    });

    await user.click(inNav().getByRole('button', { name: 'Financeiro' }));
    const panel = await screen.findByRole('dialog', { name: 'Financeiro' });
    await user.click(within(panel).getByRole('link', { name: 'Cupons' }));

    expect(path()).toBe('/plataforma/cupons');
    await waitFor(() => expect(panel).not.toBeInTheDocument());
    expect(
      inNav().getByRole('button', { name: 'Financeiro, você está em Cupons' }),
    ).toBeInTheDocument();
  });

  it('começa recolhido no tablet, até a pessoa abrir', async () => {
    onPreferences();
    setViewportWidth(800);
    const { user } = renderApp('/app/pacientes', { as: 'ana' });
    await user.click(inNav().getByRole('button', { name: 'Abrir menu' }));
    expect(
      inNav().getByRole('button', { name: 'Recolher menu' }),
    ).toBeVisible();
  });

  it.each([
    { width: 1280, button: 'Recolher menu' },
    { width: 800, button: 'Abrir menu' },
  ])(
    'mudar de tela não abre nem recolhe o menu ($width px)',
    async ({ width, button }) => {
      setViewportWidth(width);
      const { user, path } = renderApp('/app/inicio', { as: 'ana' });

      for (const name of ['Agenda', 'Pacientes', 'Agenda', 'Início']) {
        await user.click(inNav().getByRole('link', { name }));
        expect(inNav().getByRole('button', { name: button })).toBeVisible();
      }
      expect(path()).toBe('/app/inicio');
    },
  );
});

describe('barra do topo', () => {
  it('o Voltar fecha a lista de clínicas', async () => {
    const { user, router } = renderApp('/app/inicio', { as: 'ana' });
    await user.click(inNav().getByRole('link', { name: 'Pacientes' }));
    await user.click(
      screen.getByRole('button', { name: 'Clínica Modelo, trocar de clínica' }),
    );
    await screen.findByRole('dialog');
    await act(() => router.navigate(-1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('quem tem mais de uma clínica troca, e vai ao Início da nova', async () => {
    const { user, path, router } = renderApp('/app/vendas', { as: 'ana' });

    await user.click(
      screen.getByRole('button', { name: 'Clínica Modelo, trocar de clínica' }),
    );
    await user.click(
      await screen.findByRole('button', { name: /Clínica Modelo Jardins/ }),
    );
    expect(
      await screen.findByRole('button', {
        name: 'Clínica Modelo Jardins, trocar de clínica',
      }),
    ).toBeInTheDocument();
    expect(path()).toBe('/app/inicio');
    // Um F5 aqui não repete a troca.
    expect(router.state.location.state).toBeNull();
  });

  it('a clínica atual só fecha a lista', async () => {
    const { user, path } = renderApp('/app/vendas', { as: 'ana' });
    await user.click(
      screen.getByRole('button', { name: 'Clínica Modelo, trocar de clínica' }),
    );
    const panel = await screen.findByRole('dialog');
    await user.click(within(panel).getByRole('button', { current: true }));
    await waitFor(() => expect(panel).not.toBeInTheDocument());
    expect(path()).toBe('/app/vendas');
  });

  it('se a troca falha, avisa e fica na mesma clínica', async () => {
    server.use(
      http.post(apiUrl('/auth/clinic'), () =>
        apiErrorResponse(403, 'FORBIDDEN', 'Você não tem mais acesso.'),
      ),
    );
    const { user } = renderApp('/app/inicio', { as: 'ana' });
    await user.click(
      screen.getByRole('button', { name: 'Clínica Modelo, trocar de clínica' }),
    );
    await user.click(await screen.findByRole('button', { name: /Jardins/ }));
    // O texto aparece no aviso e no canto que o leitor de tela lê.
    await screen.findAllByText('Você não tem mais acesso.');
    expect(
      screen.getByRole('button', { name: 'Clínica Modelo, trocar de clínica' }),
    ).toBeInTheDocument();
  });

  it('"Ver todas as clínicas" abre a escolha', async () => {
    const { user, path } = renderApp('/app/inicio', { as: 'ana' });
    await user.click(
      screen.getByRole('button', { name: 'Clínica Modelo, trocar de clínica' }),
    );
    await user.click(
      await screen.findByRole('link', { name: 'Ver todas as clínicas' }),
    );
    expect(path()).toBe('/escolher-clinica');
  });

  it('com uma clínica só, o nome não é botão', () => {
    renderApp('/app/inicio', { as: 'carla' });
    expect(screen.getByText('Clínica Modelo')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /trocar de clínica/ }),
    ).toBeNull();
  });

  it('o sino abre a lista vazia', async () => {
    const { user } = renderApp('/app/inicio', { as: 'ana' });

    await user.click(
      screen.getByRole('button', { name: 'Avisos, nenhum novo' }),
    );
    const panel = await screen.findByRole('dialog', { name: 'Avisos' });
    expect(within(panel).getByText('Nenhum aviso por aqui.')).toBeVisible();
    await user.click(within(panel).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(panel).not.toBeInTheDocument());
  });

  it('"Sair", na lista do avatar, volta para a entrada', async () => {
    const { user, path } = renderApp('/app/inicio', { as: 'ana' });

    await user.click(
      screen.getByRole('button', { name: 'Sua conta, Ana Lima' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Sair' }));

    await waitFor(() => expect(path()).toBe('/entrar'));
    expect(screen.queryByText(/sessão terminou/)).toBeNull();
  });

  it('sem conexão, o "Sair" avisa e a pessoa continua dentro', async () => {
    server.use(http.post(apiUrl('/auth/logout'), () => HttpResponse.error()));
    const { user, path } = renderApp('/app/inicio', { as: 'ana' });
    await user.click(
      screen.getByRole('button', { name: 'Sua conta, Ana Lima' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Sair' }));
    await screen.findAllByText(/conex/i);
    expect(path()).toBe('/app/inicio');
  });

  it('a ajuda abre dentro da lista do avatar', async () => {
    const { user, path } = renderApp('/app/inicio', { as: 'ana' });
    await user.click(
      screen.getByRole('button', { name: 'Sua conta, Ana Lima' }),
    );
    const panel = await screen.findByRole('dialog', { name: 'Sua conta' });
    await user.click(
      within(panel).getByRole('button', { name: 'Ajuda e suporte' }),
    );
    await user.click(
      within(panel).getByRole('link', { name: 'Abrir chamado' }),
    );
    expect(path()).toBe('/app/ajuda/novo-chamado');
  });
});

describe('celular', () => {
  it('mostra o título no topo e a barra de baixo', () => {
    setViewportWidth(390);
    renderApp('/app/agenda', { as: 'fernanda' });

    expect(
      screen.getByRole('heading', { level: 1, name: 'Agenda' }),
    ).toBeInTheDocument();
    expect(
      inNav()
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Início', 'Agenda', 'Pacientes', 'Caixa', 'Vendas']);
    expect(inNav().queryByRole('button')).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('em "Mais", Configurações abre as áreas na própria folha', async () => {
    setViewportWidth(390);
    const { user, path } = renderApp('/app/inicio', { as: 'ana' });

    await user.click(inNav().getByRole('button', { name: 'Mais' }));
    const sheet = await screen.findByRole('dialog', { name: 'Mais' });
    await user.click(
      within(sheet).getByRole('button', { name: 'Configurações' }),
    );
    expect(path()).toBe('/app/inicio');
    await user.click(within(sheet).getByRole('link', { name: 'Metas' }));

    expect(path()).toBe('/app/configuracoes/metas');
    await waitFor(() => expect(sheet).not.toBeInTheDocument());
  });

  it('com a folha aberta, outro item da barra ou o Voltar a fecham', async () => {
    setViewportWidth(390);
    const { user, path, router } = renderApp('/app/inicio', { as: 'ana' });
    const more = inNav().getByRole('button', { name: 'Mais' });
    const agenda = inNav().getByRole('link', { name: 'Agenda' });

    await user.click(more);
    await screen.findByRole('dialog', { name: 'Mais' });
    await user.click(agenda);
    expect(path()).toBe('/app/agenda');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(more);
    await screen.findByRole('dialog', { name: 'Mais' });
    await act(() => router.navigate(-1));
    expect(path()).toBe('/app/inicio');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it.each([
    { button: 'Sua conta, Ana Lima', panel: 'Sua conta' },
    { button: 'Avisos, nenhum novo', panel: 'Avisos' },
  ])(
    'com a folha aberta, abrir "$panel" a fecha',
    async ({ button, panel }) => {
      setViewportWidth(390);
      const { user } = renderApp('/app/inicio', { as: 'ana' });
      const target = screen.getByRole('button', { name: button });

      await user.click(inNav().getByRole('button', { name: 'Mais' }));
      const sheet = await screen.findByRole('dialog', { name: 'Mais' });
      await user.click(target);

      expect(await screen.findByRole('dialog', { name: panel })).toBeVisible();
      await waitFor(() => expect(sheet).not.toBeInTheDocument());
    },
  );

  it('na plataforma, um grupo da barra abre a folha com as áreas dele', async () => {
    setViewportWidth(390);
    const { user, path } = renderApp('/plataforma/visao-geral', {
      as: 'bruno',
    });

    await user.click(inNav().getByRole('button', { name: 'Suporte' }));
    const sheet = await screen.findByRole('dialog', { name: 'Suporte' });
    await user.click(within(sheet).getByRole('link', { name: 'Chamados' }));
    expect(path()).toBe('/plataforma/chamados');
  });

  it('o sino abre a folha do topo', async () => {
    setViewportWidth(390);
    const { user } = renderApp('/app/inicio', { as: 'carla' });
    await user.click(
      screen.getByRole('button', { name: 'Avisos, nenhum novo' }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'Avisos' }),
    ).toBeInTheDocument();
  });

  it('quem tem mais de uma clínica troca pela lista do avatar', async () => {
    setViewportWidth(390);
    const { user } = renderApp('/app/inicio', { as: 'ana' });
    const account = screen.getByRole('button', { name: 'Sua conta, Ana Lima' });

    await user.click(account);
    await user.click(
      await screen.findByRole('button', { name: /^Trocar de clínica/ }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Clínica Modelo Jardins' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(account);
    expect(
      await screen.findByRole('button', { name: /^Trocar de clínica/ }),
    ).toHaveTextContent('Clínica Modelo Jardins');
  });

  it('com uma clínica só, a lista do avatar não tem a troca', async () => {
    setViewportWidth(390);
    const { user } = renderApp('/app/inicio', { as: 'carla' });
    await user.click(
      screen.getByRole('button', { name: 'Sua conta, Carla Souza' }),
    );
    await screen.findByRole('dialog', { name: 'Sua conta' });
    expect(screen.queryByText('Trocar de clínica')).toBeNull();
  });

  it('girar o aparelho troca a moldura e mantém a tela', () => {
    setViewportWidth(390);
    renderApp('/app/pacientes', { as: 'ana' });
    const main = screen.getByRole('main');

    setViewportWidth(844);

    expect(screen.getByRole('main')).toBe(main);
    expect(inNav().getByRole('button', { name: 'Abrir menu' })).toBeVisible();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Pacientes' }),
    ).toBeInTheDocument();
  });
});
