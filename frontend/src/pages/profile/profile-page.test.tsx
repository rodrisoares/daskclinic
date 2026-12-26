import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AccountSession,
  EmailChange,
  TwoFactorStatus,
} from '@/lib/account/account-api';
import { apiUrl } from '@/lib/api/api-url';
import type { SessionView } from '@/lib/session/session-api';
import { SESSION_SIGNAL_KEY } from '@/lib/session/session-provider';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { myProfessional } from '@/test/professionals';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';
import { setViewportWidth } from '@/test/viewport';

type Method = 'get' | 'post' | 'patch' | 'delete';
type Reply = Response | (() => Response);

/** Combina as respostas de uma rota, uma por vez, e guarda o que foi mandado. */
function on(method: Method, path: string, ...replies: Reply[]) {
  const sent: unknown[] = [];
  let next = 0;
  server.use(
    http[method](apiUrl(path), async ({ request }) => {
      const text = await request.text();
      sent.push(text ? JSON.parse(text) : null);
      const reply = replies[Math.min(next++, replies.length - 1)];
      return typeof reply === 'function' ? reply() : reply.clone();
    }),
  );
  return sent;
}

const noContent = () => new HttpResponse(null, { status: 204 });
const json = (body: object) => () => HttpResponse.json(body);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const emailDialog = () =>
  screen.queryByRole('dialog', { name: 'Trocar o e-mail de acesso' });
const nav = () => screen.getByRole('navigation', { name: 'Seções do perfil' });
const sectionNames = () =>
  within(nav())
    .getAllByRole('link')
    .map((link) => link.textContent);

const CHANGE: EmailChange = {
  newEmail: 'nova@exemplo.com',
  expiresAt: '2026-12-22T18:00:00.000Z',
  attemptsLeft: 5,
  resendInSeconds: 60,
  sendsLeft: 2,
};
const pending = (over: Partial<EmailChange> = {}) =>
  json({ pending: { ...CHANGE, ...over } });

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, 0, 1000, 100),
  );
  on('get', '/account/email-change', json({ pending: null }));
  on('get', '/my-professional', json(myProfessional({ protocols: [] })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('seções', () => {
  it('sem seção no endereço, abre Dados pessoais, e o Voltar não prende', async () => {
    const { path, router, user } = renderApp('/app/inicio', { as: 'fernanda' });
    await user.click(screen.getByRole('link', { name: /abrir Meu perfil/ }));
    expect(path()).toBe('/app/meu-perfil/dados-pessoais');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Meu perfil' }),
    ).toBeVisible();
    expect(
      screen.getByText('Fernanda Lopes · Recepção da Clínica Modelo'),
    ).toBeVisible();
    expect(document.title).toBe('Meu perfil · DaskClinic');
    await act(() => router.navigate(-1));
    expect(path()).toBe('/app/inicio');
  });

  it('cada papel vê as suas', () => {
    const own = [
      'Dados pessoais',
      'Senha',
      'Verificação em duas etapasDesligada',
      'Sessões e aparelhos',
    ];
    const common = [
      'Tema',
      'AvisosEm breve',
      'Notificações no aparelhoEm breve',
    ];
    const attending = [
      'Perfil profissional',
      'Grade de horários',
      'Protocolos',
      'Agenda no celularEm breve',
    ];
    const limits = 'O que eu posso fazerEm breve';

    const ana = renderApp('/app/meu-perfil', { as: 'ana' });
    expect(sectionNames()).toEqual([...own, ...common, ...attending]);
    expect(
      screen.getByText(
        'Ana Lima · Dono(a) titular da Clínica Modelo · também atende',
      ),
    ).toBeVisible();
    ana.unmount();
    const fernanda = renderApp('/app/meu-perfil', { as: 'fernanda' });
    expect(sectionNames()).toEqual([...own, limits, ...common]);
    fernanda.unmount();
    const carla = renderApp('/app/meu-perfil', { as: 'carla' });
    expect(sectionNames()).toEqual([...own, limits, ...common, ...attending]);
    expect(
      screen.getByText('Carla Souza · Profissional na Clínica Modelo'),
    ).toBeVisible();
    carla.unmount();
    const bruno = renderApp('/plataforma/meu-perfil', { as: 'bruno' });
    expect(sectionNames()).toEqual([
      ...own.map((name) => name.replace('Desligada', 'Ligada')),
      ...common,
    ]);
    expect(screen.queryByText('Suas clínicas')).toBeNull();
    bruno.unmount();
  });

  it('"Preferências de avisos" abre a seção Avisos, ainda por fazer', async () => {
    const { user, path } = renderApp('/app/inicio', { as: 'ana' });
    await user.click(button('Sua conta, Ana Lima'));
    await user.click(
      await screen.findByRole('link', { name: 'Preferências de avisos' }),
    );
    expect(path()).toBe('/app/meu-perfil/avisos');
    expect(screen.getByRole('heading', { name: 'Avisos' })).toBeVisible();
    expect(screen.getByText('Esta parte ainda não está pronta.')).toBeVisible();
    expect(
      within(nav()).getByRole('link', { current: 'page' }),
    ).toHaveTextContent('Avisos');
  });

  it.each([
    '/app/meu-perfil/nada',
    '/app/meu-perfil/permissoes',
    '/app/meu-perfil/senha/nada',
  ])('uma seção que não é da pessoa não é encontrada (%s)', (address) => {
    const { path } = renderApp(address, { as: 'ana' });
    expect(path()).toBe(address);
    expect(
      screen.getByRole('heading', { name: 'Página não encontrada' }),
    ).toBeVisible();
    expect(document.title).toBe('Página não encontrada · DaskClinic');
  });

  it('no celular, a lista abre cada seção sozinha, e o botão volta a ela', async () => {
    setViewportWidth(390);
    const { user, path } = renderApp('/app/meu-perfil', { as: 'fernanda' });
    expect(path()).toBe('/app/meu-perfil');
    expect(
      screen.queryByRole('heading', { name: 'Dados pessoais' }),
    ).toBeNull();

    await user.click(within(nav()).getByRole('link', { name: 'Tema' }));
    expect(path()).toBe('/app/meu-perfil/tema');
    expect(
      screen.queryByRole('navigation', { name: 'Seções do perfil' }),
    ).toBeNull();
    await user.click(button('Voltar às seções'));
    await waitFor(() => expect(path()).toBe('/app/meu-perfil'));
  });

  it('no celular, uma seção aberta pelo endereço também volta à lista', async () => {
    setViewportWidth(390);
    const { user, path } = renderApp('/app/meu-perfil/tema', { as: 'ana' });
    await user.click(button('Voltar às seções'));
    expect(path()).toBe('/app/meu-perfil');
    expect(nav()).toBeVisible();
  });
});

describe('dados pessoais', () => {
  it('salva o nome e o celular, e o menu já mostra o nome novo', async () => {
    const next: SessionView = {
      ...SESSIONS.ana,
      user: { ...SESSIONS.ana.user, name: 'Ana Reis', phone: null },
    };
    const sent = on('patch', '/account/profile', json(next));
    const { user } = renderApp('/app/meu-perfil/dados-pessoais', { as: 'ana' });
    const phone = screen.getByLabelText(/^Celular/);
    expect(phone).toHaveValue('(11) 98402-7716');

    await user.clear(phone);
    await user.type(phone, '1133334444');
    const name = screen.getByLabelText('Nome completo');
    await user.clear(name);
    await user.click(button('Salvar alterações'));
    expect(await screen.findByText('Digite o seu nome.')).toBeVisible();
    expect(
      screen.getByText('Celular inválido. Use o DDD e o número.'),
    ).toBeVisible();

    await user.type(name, ' Ana Reis ');
    await user.clear(phone);
    await user.click(button('Salvar alterações'));
    expect(await screen.findByText('Dados salvos.')).toBeVisible();
    expect(sent).toEqual([{ name: 'Ana Reis', phone: null }]);
    expect(button('Sua conta, Ana Reis')).toBeVisible();
    expect(name).toHaveValue('Ana Reis');
  });

  it('o que outra aba salvou aparece no campo não mexido, e não é desfeito', async () => {
    const elsewhere: SessionView = {
      ...SESSIONS.ana,
      user: { ...SESSIONS.ana.user, name: 'Ana Souza' },
    };
    on('get', '/auth/session', json(elsewhere));
    const sent = on(
      'patch',
      '/account/profile',
      json({
        ...elsewhere,
        user: { ...elsewhere.user, phone: '11987651234' },
      }),
    );
    const { user } = renderApp('/app/meu-perfil/dados-pessoais', { as: 'ana' });
    const phone = screen.getByLabelText(/^Celular/);
    await user.clear(phone);
    await user.type(phone, '11987651234');

    localStorage.setItem(SESSION_SIGNAL_KEY, 'outra aba');
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: SESSION_SIGNAL_KEY }),
      );
    });
    await waitFor(() =>
      expect(screen.getByLabelText('Nome completo')).toHaveValue('Ana Souza'),
    );
    expect(phone).toHaveValue('(11) 98765-1234');

    await user.click(button('Salvar alterações'));
    expect(await screen.findByText('Dados salvos.')).toBeVisible();
    expect(sent).toEqual([{ phone: '11987651234' }]);
  });

  it('guarda o lugar do "Trocar e-mail" até saber se há uma troca aberta', async () => {
    renderApp('/app/meu-perfil/dados-pessoais', { as: 'ana' });
    const place = screen.getByText('Trocar e-mail').closest('button');
    expect(place).toBeDisabled();
    expect(place).toHaveClass('invisible');
    expect(
      await screen.findByRole('button', { name: 'Trocar e-mail' }),
    ).toBeEnabled();
  });

  it('com algo sem salvar, pergunta antes de trocar de seção', async () => {
    const { user, path } = renderApp('/app/meu-perfil/dados-pessoais', {
      as: 'ana',
    });
    const name = await screen.findByLabelText('Nome completo');
    await user.type(name, ' Souza');
    const goToTheme = () =>
      user.click(within(nav()).getByRole('link', { name: 'Tema' }));

    await goToTheme();
    await user.click(
      await screen.findByRole('button', { name: 'Continuar editando' }),
    );
    expect(path()).toBe('/app/meu-perfil/dados-pessoais');
    expect(name).toHaveValue('Ana Lima Souza');

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await goToTheme();
    await user.click(await screen.findByRole('button', { name: 'Descartar' }));
    await waitFor(() => expect(path()).toBe('/app/meu-perfil/tema'));
  });

  it('com a janela do e-mail aberta, a pergunta é uma só', async () => {
    const warn = vi.spyOn(console, 'warn');
    const { user, router, path } = renderApp('/app/meu-perfil/dados-pessoais', {
      as: 'ana',
    });
    await user.type(await screen.findByLabelText('Nome completo'), ' Souza');
    await user.click(
      await screen.findByRole('button', { name: 'Trocar e-mail' }),
    );
    for (const typed of ['', 'nova@']) {
      if (typed) await user.type(screen.getByLabelText('E-mail novo'), typed);
      await act(() => router.navigate('/app/meu-perfil/tema'));
      await user.click(
        await screen.findByRole('button', { name: 'Continuar editando' }),
      );
      await waitFor(() =>
        expect(
          screen.queryByRole('button', { name: 'Continuar editando' }),
        ).toBeNull(),
      );
      expect(path()).toBe('/app/meu-perfil/dados-pessoais');
    }
    expect(warn).not.toHaveBeenCalled();
  });

  it('mostra a recusa da API no campo', async () => {
    on(
      'patch',
      '/account/profile',
      apiErrorResponse(400, 'VALIDATION_ERROR', 'x', {
        fields: { phone: ['Digite um celular válido, com o DDD.'] },
      }),
    );
    const { user } = renderApp('/app/meu-perfil/dados-pessoais', { as: 'ana' });
    await user.click(button('Salvar alterações'));
    expect(
      await screen.findByText('Digite um celular válido, com o DDD.'),
    ).toBeVisible();
  });

  it('lista as clínicas, com o papel e a data, e ordena', async () => {
    const { user } = renderApp('/app/meu-perfil/dados-pessoais', { as: 'ana' });
    const table = screen.getByRole('table', { name: 'Suas clínicas' });
    const rows = () =>
      within(table)
        .getAllByRole('rowheader')
        .map((cell) => cell.textContent);
    expect(rows()).toEqual(['Clínica Modelo', 'Clínica Modelo Jardins']);
    expect(
      within(table).getByText('Dono(a) titular · também atende'),
    ).toBeVisible();
    expect(within(table).getByText('02/03/2026')).toBeVisible();
    await user.click(within(table).getByRole('button', { name: 'Clínica' }));
    expect(rows()).toEqual(['Clínica Modelo Jardins', 'Clínica Modelo']);
  });
});

describe('troca do e-mail', () => {
  const open = async () => {
    const view = renderApp('/app/meu-perfil/dados-pessoais', { as: 'ana' });
    await view.user.click(
      await screen.findByRole('button', { name: 'Trocar e-mail' }),
    );
    await screen.findByText('Passo 1 de 2');
    return view;
  };

  it('pede a senha, manda o código e troca', async () => {
    const started = on(
      'post',
      '/account/email-change',
      apiErrorResponse(400, 'INVALID_PASSWORD', 'x'),
      pending(),
    );
    const next: SessionView = {
      ...SESSIONS.ana,
      user: { ...SESSIONS.ana.user, email: CHANGE.newEmail },
    };
    const confirmed = on(
      'post',
      '/account/email-change/confirm',
      apiErrorResponse(400, 'EMAIL_CODE_INVALID', 'x', { attemptsLeft: 4 }),
      apiErrorResponse(400, 'EMAIL_CODE_INVALID', 'x', { attemptsLeft: 1 }),
      json(next),
    );
    const { user } = await open();
    const address = screen.getByLabelText('E-mail novo');
    await user.type(address, 'ANA@exemplo.com');
    await user.click(button('Enviar o código'));
    expect(
      await screen.findByText('Digite um e-mail válido e diferente do atual.'),
    ).toBeVisible();
    expect(screen.getByText(/^Digite a senha atual/)).toBeVisible();

    await user.clear(address);
    await user.type(address, 'nova@exemplo.com');
    await user.type(screen.getByLabelText('Senha atual'), 'Modelo#2026');
    await user.click(button('Enviar o código'));
    expect(await screen.findByText('Senha incorreta.')).toBeVisible();
    await user.click(button('Enviar o código'));

    await screen.findByText('Passo 2 de 2');
    expect(started.at(-1)).toEqual({
      newEmail: 'nova@exemplo.com',
      password: 'Modelo#2026',
    });
    expect(screen.getByText(/O reenvio libera em (1:00|0:59)\./)).toBeVisible();

    const code = screen.getByLabelText('Código do e-mail novo');
    await user.type(code, '111111');
    await user.click(button('Confirmar e trocar'));
    expect(
      await screen.findByText('Código incorreto. Restam 4 de 5 tentativas.'),
    ).toBeVisible();
    await user.click(button('Confirmar e trocar'));
    expect(
      await screen.findByText('Código incorreto. Resta 1 de 5 tentativas.'),
    ).toBeVisible();
    await user.clear(code);
    await user.type(code, '123456');
    await user.click(button('Confirmar e trocar'));

    expect(
      await screen.findByText(/^E-mail trocado\. Agora você entra com nova@/),
    ).toBeVisible();
    await waitFor(() => expect(emailDialog()).toBeNull());
    expect(screen.getByLabelText('E-mail de acesso')).toHaveValue(
      'nova@exemplo.com',
    );
    expect(confirmed.at(-1)).toEqual({ code: '123456' });
    expect(button('Trocar e-mail')).toBeVisible();
  });

  it('"Confirmar depois" deixa a faixa, que volta ao código ou cancela', async () => {
    on('post', '/account/email-change', pending());
    const canceled = on('delete', '/account/email-change', noContent);
    const { user } = await open();
    await user.type(screen.getByLabelText('E-mail novo'), 'nova@exemplo.com');
    await user.type(screen.getByLabelText('Senha atual'), 'Modelo#2026');
    await user.click(button('Enviar o código'));
    await user.click(
      await screen.findByRole('button', { name: 'Confirmar depois' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(
      screen.getByText('Aguardando confirmação: nova@exemplo.com.'),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Trocar e-mail' })).toBeNull();

    await user.click(button('Digitar o código'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Passo 2 de 2')).toBeVisible();
    await user.click(
      within(dialog).getByRole('button', { name: 'Cancelar a troca' }),
    );
    expect(await screen.findByText(/^Troca cancelada\./)).toBeVisible();
    await waitFor(() => expect(emailDialog()).toBeNull());
    expect(canceled).toHaveLength(1);
    expect(button('Trocar e-mail')).toBeVisible();
  });

  it('reenvia quando libera, e a contagem recomeça', async () => {
    on('get', '/account/email-change', pending({ resendInSeconds: 0 }));
    const sent = on('post', '/account/email-change/resend', pending());
    const { user } = renderApp('/app/meu-perfil/dados-pessoais', { as: 'ana' });
    await user.click(
      await screen.findByRole('button', { name: 'Digitar o código' }),
    );
    await user.click(
      await screen.findByRole('button', { name: 'Reenviar o código' }),
    );
    expect(await screen.findByText(/O reenvio libera em/)).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Reenviar o código' }),
    ).toBeNull();
    expect(sent).toHaveLength(1);
  });

  it('se a troca acabou em outro lugar, fecha e explica', async () => {
    on('get', '/account/email-change', pending(), json({ pending: null }));
    on(
      'post',
      '/account/email-change/confirm',
      apiErrorResponse(409, 'EMAIL_CHANGE_MISSING', 'Comece de novo.'),
    );
    const { user } = renderApp('/app/meu-perfil/dados-pessoais', { as: 'ana' });
    await user.click(
      await screen.findByRole('button', { name: 'Digitar o código' }),
    );
    await user.type(
      await screen.findByLabelText('Código do e-mail novo'),
      '123456',
    );
    await user.click(button('Confirmar e trocar'));
    expect(
      await screen.findByText('Comece de novo.', { selector: 'p' }),
    ).toBeVisible();
    expect(
      await screen.findByRole('button', { name: 'Trocar e-mail' }),
    ).toBeVisible();
  });

  it('fechar com o e-mail digitado pergunta antes', async () => {
    const { user } = await open();
    await user.type(screen.getByLabelText('E-mail novo'), 'nova');
    await user.click(button('Fechar sem trocar'));
    await user.click(await screen.findByRole('button', { name: 'Descartar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(button('Trocar e-mail'));
    expect(await screen.findByLabelText('E-mail novo')).toHaveValue('');
  });
});

describe('senha', () => {
  const fill = async (
    user: ReturnType<typeof renderApp>['user'],
    current: string,
    next: string,
  ) => {
    await user.type(screen.getByLabelText('Senha atual'), current);
    await user.type(screen.getByLabelText('Senha nova'), next);
    await user.type(screen.getByLabelText('Repita a senha nova'), next);
  };

  it('troca e, por padrão, sai dos outros aparelhos', async () => {
    const sent = on('post', '/auth/password/change', noContent);
    const reads = on('get', '/auth/session', json(SESSIONS.ana));
    const { user } = renderApp('/app/meu-perfil/senha', { as: 'ana' });
    expect(screen.getByText(/^Última troca em 14\/11\/2026\./)).toBeVisible();
    expect(screen.getByText('Faltam 5 de 5 regras.')).toBeVisible();
    await fill(user, 'Modelo#2026', 'Nova#2027');
    expect(screen.getByText('A senha cumpre todas as regras.')).toBeVisible();
    await user.click(button('Trocar a senha'));
    expect(
      await screen.findByText(
        'Senha trocada. Mandamos um aviso de segurança para ana@exemplo.com.',
      ),
    ).toBeVisible();
    expect(sent).toEqual([
      {
        currentPassword: 'Modelo#2026',
        newPassword: 'Nova#2027',
        signOutOthers: true,
      },
    ]);
    expect(screen.getByLabelText('Senha atual')).toHaveValue('');
    await waitFor(() => expect(reads).toHaveLength(1));
  });

  it('sem a data, mostra só a frase, e aponta os erros', async () => {
    const sent = on(
      'post',
      '/auth/password/change',
      apiErrorResponse(400, 'INVALID_PASSWORD', 'x'),
      apiErrorResponse(400, 'PASSWORD_REUSED', 'x'),
    );
    const { user } = renderApp('/app/meu-perfil/senha', { as: 'fernanda' });
    expect(
      screen.getByText('Use uma senha que você não usa em outro lugar.'),
    ).toBeVisible();
    await user.click(button('Trocar a senha'));
    expect(
      await screen.findByText(
        'Digite a senha atual para confirmar que é você.',
      ),
    ).toBeVisible();
    await fill(user, 'Modelo#2026', 'Nova#2027');
    await user.click(screen.getByLabelText(/^Sair dos outros aparelhos/));
    await user.click(button('Trocar a senha'));
    expect(await screen.findByText('Senha incorreta.')).toBeVisible();
    expect(sent[0]).toMatchObject({ signOutOthers: false });
    await user.click(button('Trocar a senha'));
    expect(
      await screen.findByText('A senha nova precisa ser diferente da atual.'),
    ).toBeVisible();
  });
});

describe('verificação em duas etapas', () => {
  const OFF: TwoFactorStatus = {
    enabled: false,
    enabledAt: null,
    recoveryCodesLeft: 0,
    recoveryCodesGeneratedAt: null,
  };
  const ON: TwoFactorStatus = {
    enabled: true,
    enabledAt: '2026-03-03T15:00:00.000Z',
    recoveryCodesLeft: 7,
    recoveryCodesGeneratedAt: '2026-03-03T15:00:00.000Z',
  };
  const codes = Array.from({ length: 10 }, (_, index) => `AAAA-BBB${index}`);
  const enabledSession: SessionView = {
    ...SESSIONS.ana,
    twoFactorEnabled: true,
  };
  const ADDRESS = '/app/meu-perfil/verificacao';
  const type = async (
    user: ReturnType<typeof renderApp>['user'],
    code?: string,
  ) => {
    await user.type(await screen.findByLabelText('Senha atual'), 'Modelo#2026');
    if (code) {
      await user.type(
        screen.getByLabelText('Código de 6 números do app'),
        code,
      );
    }
  };

  it('ativa com a senha, nas três etapas', async () => {
    on('get', '/auth/two-factor', json(OFF), json(ON));
    on('get', '/auth/session', json(enabledSession));
    const setups = on(
      'post',
      '/auth/two-factor/setup',
      apiErrorResponse(400, 'INVALID_PASSWORD', 'x'),
      json({ secret: 'ABCD EFGH', qrCodeDataUrl: 'data:image/png;base64,' }),
    );
    on(
      'post',
      '/auth/two-factor/enable',
      apiErrorResponse(400, 'TWO_FACTOR_CODE_INVALID', 'x'),
      json({ recoveryCodes: codes }),
    );
    const { user, router, path } = renderApp(ADDRESS, { as: 'ana' });
    await user.click(
      await screen.findByRole('button', { name: 'Ativar a verificação' }),
    );
    await type(user);
    await user.click(button('Continuar'));
    expect(await screen.findByText('Senha incorreta.')).toBeVisible();
    await user.click(button('Continuar'));

    await screen.findByRole('heading', {
      name: 'Leia o QR code com o aplicativo',
    });
    expect(setups.at(-1)).toEqual({ password: 'Modelo#2026' });
    expect(screen.getByText('Ativando…')).toBeVisible();
    await user.click(await screen.findByRole('button', { name: /Já li/ }));
    const code = screen.getByLabelText('Código de 6 números do app');
    await user.type(code, '000000');
    await user.click(button('Verificar'));
    expect(await screen.findByText(/^Código incorreto\./)).toBeVisible();
    await user.clear(code);
    await user.type(code, '123456');
    await user.click(button('Verificar'));

    await screen.findByText('AAAA-BBB0');
    await act(() => router.navigate('/app/inicio'));
    await user.click(
      await screen.findByRole('button', { name: 'Voltar aos códigos' }),
    );
    expect(path()).toBe(ADDRESS);
    await user.click(screen.getByLabelText(/^Guardei os códigos/));
    await user.click(button('Concluir e ligar a verificação'));
    expect(
      await screen.findByText(/^Verificação em duas etapas ligada\./),
    ).toBeVisible();
    expect(
      await screen.findByText(/^Desde 03\/03\/2026, com aplicativo/),
    ).toBeVisible();
    expect(nav()).toHaveTextContent('Ligada');
  });

  it('desistir no QR code volta ao começo', async () => {
    on('get', '/auth/two-factor', json(OFF));
    on(
      'post',
      '/auth/two-factor/setup',
      json({ secret: 'ABCD', qrCodeDataUrl: 'data:image/png;base64,' }),
    );
    const { user } = renderApp(ADDRESS, { as: 'ana' });
    await user.click(
      await screen.findByRole('button', { name: 'Ativar a verificação' }),
    );
    await type(user);
    await user.click(button('Continuar'));
    await screen.findByText('Ativando…');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(button('Cancelar'));
    expect(button('Ativar a verificação')).toBeVisible();
  });

  it('exigida pela clínica, não dá para desligar', async () => {
    on('get', '/auth/two-factor', json(ON));
    renderApp(ADDRESS, {
      session: {
        ...SESSIONS.fernanda,
        twoFactorEnabled: true,
        clinics: [
          {
            ...SESSIONS.fernanda.clinics[0],
            twoFactorRequiredSince: new Date().toISOString(),
          },
        ],
      },
    });
    expect(
      await screen.findByRole('button', { name: 'Desligar' }),
    ).toBeDisabled();
    expect(
      screen.getByText(
        'A Clínica Modelo exige a verificação em duas etapas. Enquanto exigir, não dá para desligar.',
      ),
    ).toBeVisible();
  });

  it('desliga com a senha e o código', async () => {
    on('get', '/auth/two-factor', json(ON), json(OFF));
    on('get', '/auth/session', json(SESSIONS.ana));
    const sent = on(
      'post',
      '/auth/two-factor/disable',
      apiErrorResponse(400, 'TWO_FACTOR_CODE_INVALID', 'x'),
      noContent,
    );
    const { user } = renderApp(ADDRESS, { session: enabledSession });
    await user.click(await screen.findByRole('button', { name: 'Desligar' }));
    await type(user, '123456');
    const dialog = screen.getByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Desligar' });
    await user.click(confirm);
    expect(await screen.findByText(/^Código incorreto\./)).toBeVisible();
    await user.click(confirm);
    expect(
      await screen.findByRole('button', { name: 'Ativar a verificação' }),
    ).toBeVisible();
    expect(sent.at(-1)).toEqual({ password: 'Modelo#2026', code: '123456' });
    expect(nav()).toHaveTextContent('Desligada');
  });

  it('sem o celular, desliga com um código de recuperação', async () => {
    on('get', '/auth/two-factor', json(ON), json(OFF));
    on('get', '/auth/session', json(SESSIONS.ana));
    const sent = on(
      'post',
      '/auth/two-factor/disable',
      apiErrorResponse(400, 'TWO_FACTOR_CODE_INVALID', 'Código incorreto.'),
      noContent,
    );
    const { user } = renderApp(ADDRESS, { session: enabledSession });
    await user.click(await screen.findByRole('button', { name: 'Desligar' }));
    await type(user, '123');
    await user.click(button('Sem o celular? Use um código de recuperação'));
    const code = screen.getByLabelText('Código de recuperação');
    expect(code).toHaveValue('');
    const confirm = within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Desligar',
    });
    await user.type(code, 'aaaa');
    await user.click(confirm);
    expect(await screen.findByText(/^Confira o código: são 8/)).toBeVisible();
    await user.type(code, 'bbb0');
    await user.click(confirm);
    expect(await screen.findByText('Código incorreto.')).toBeVisible();
    await user.click(confirm);
    await screen.findByRole('button', { name: 'Ativar a verificação' });
    expect(sent.at(-1)).toEqual({ password: 'Modelo#2026', code: 'AAAA-BBB0' });
  });

  it('a equipe não desliga, mas gera códigos novos', async () => {
    on('get', '/auth/two-factor', json(ON));
    on('get', '/auth/session', json(SESSIONS.bruno));
    on(
      'post',
      '/auth/two-factor/recovery-codes',
      json({ recoveryCodes: codes }),
    );
    const { user } = renderApp('/plataforma/meu-perfil/verificacao', {
      as: 'bruno',
    });
    expect(
      await screen.findByText('Obrigatória para a equipe da plataforma'),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Desligar' })).toBeNull();
    expect(screen.getByText(/^7 de 10 disponíveis/)).toBeVisible();

    await user.click(button('Gerar novos códigos'));
    await type(user, '123456');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Gerar novos códigos',
      }),
    );
    await screen.findByText('AAAA-BBB9');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(button('Concluir'));
    expect(
      await screen.findByText('Marque que guardou os códigos para concluir.'),
    ).toBeVisible();
    await user.click(screen.getByLabelText(/^Guardei os códigos/));
    await user.click(button('Concluir'));
    expect(
      await screen.findByRole('button', { name: 'Gerar novos códigos' }),
    ).toBeVisible();
  });

  it('se a situação não chega, deixa tentar de novo', async () => {
    on(
      'get',
      '/auth/two-factor',
      apiErrorResponse(400, 'BAD_REQUEST', 'Falhou.'),
      json(OFF),
    );
    const { user } = renderApp(ADDRESS, { as: 'ana' });
    await user.click(
      await screen.findByRole('button', { name: 'Tentar de novo' }),
    );
    expect(
      await screen.findByRole('button', { name: 'Ativar a verificação' }),
    ).toBeVisible();
  });
});

describe('sessões e aparelhos', () => {
  const session = (over: Partial<AccountSession>): AccountSession => ({
    id: 'a',
    current: false,
    browser: 'Chrome',
    os: 'Windows 10/11',
    device: 'Desktop',
    ip: '203.0.113.7',
    createdAt: '2026-12-01T10:00:00.000Z',
    lastActivityAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    ...over,
  });
  const LIST = [
    session({
      id: 'old',
      browser: 'Edge',
      ip: null,
      lastActivityAt: '2026-01-03T15:00:00.000Z',
    }),
    session({ id: 'phone', browser: 'Safari', os: 'iOS', device: 'Mobile' }),
    session({ id: 'here', current: true }),
  ];
  const ADDRESS = '/app/meu-perfil/sessoes';
  const rows = () =>
    screen.getAllByRole('rowheader').map((cell) => cell.textContent);

  it('abre pela atividade mais recente e ordena pelas outras colunas', async () => {
    on('get', '/auth/sessions', HttpResponse.json(LIST));
    const { user } = renderApp(ADDRESS, { as: 'ana' });
    await screen.findByText('Este aparelho');
    expect(rows()).toEqual([
      'Chrome no Windows 10 ou 11Este aparelho',
      'Safari no iOS',
      'Edge no Windows 10 ou 11',
    ]);
    expect(screen.getByText('Há 2 horas')).toBeVisible();
    expect(screen.getByRole('columnheader', { name: 'Ações' })).toBeVisible();
    await user.click(button('Aparelho'));
    expect(rows()[1]).toBe('Edge no Windows 10 ou 11');
    // A deste aparelho não tem "Encerrar".
    expect(
      screen.getAllByRole('button', { name: /^Encerrar a sessão/ }),
    ).toHaveLength(2);
  });

  it('encerra uma e, depois, todas as outras', async () => {
    on('get', '/auth/sessions', HttpResponse.json(LIST));
    const one = on('delete', '/auth/sessions/phone', noContent);
    on('delete', '/auth/sessions', json({ ended: 1 }));
    const { user } = renderApp(ADDRESS, { as: 'ana' });
    await user.click(
      await screen.findByRole('button', {
        name: 'Encerrar a sessão: Safari no iOS',
      }),
    );
    const message = await screen.findByText('Sessão encerrada: Safari no iOS.');
    expect(message).toHaveFocus();
    expect(rows()).toHaveLength(2);
    expect(one).toHaveLength(1);

    await user.click(button('Encerrar todas as outras sessões'));
    expect(
      await screen.findByText(
        '1 sessão encerrada. Só este aparelho continua conectado.',
      ),
    ).toBeVisible();
    expect(rows()).toHaveLength(1);
    expect(button('Encerrar todas as outras sessões')).toBeDisabled();
  });

  it('uma que já tinha terminado avisa e sai da lista', async () => {
    on(
      'get',
      '/auth/sessions',
      HttpResponse.json(LIST),
      HttpResponse.json([LIST[2]]),
    );
    on(
      'delete',
      '/auth/sessions/phone',
      apiErrorResponse(404, 'NOT_FOUND', 'Esta sessão já foi encerrada.'),
    );
    const { user } = renderApp(ADDRESS, { as: 'ana' });
    await user.click(
      await screen.findByRole('button', { name: /Safari no iOS/ }),
    );
    expect(
      await screen.findByText('Esta sessão já foi encerrada.', {
        selector: 'p',
      }),
    ).toBeVisible();
    await waitFor(() => expect(rows()).toHaveLength(1));
  });
});

it('a seção Tema troca na hora e guarda na conta', async () => {
  const sent = on('patch', '/account/preferences', noContent);
  const { user } = renderApp('/app/meu-perfil/tema', { as: 'ana' });
  expect(screen.getByRole('radio', { name: /^Claro/ })).toBeChecked();
  await user.click(screen.getByRole('radio', { name: 'Escuro' }));
  expect(document.documentElement).toHaveClass('dark');
  await waitFor(() => expect(sent).toEqual([{ theme: 'DARK' }]));
  // O botão do topo e a seção mostram a mesma escolha.
  await user.click(button('Mudar para o tema claro'));
  expect(screen.getByRole('radio', { name: /^Claro/ })).toBeChecked();
  await waitFor(() => expect(sent).toHaveLength(2));
});
