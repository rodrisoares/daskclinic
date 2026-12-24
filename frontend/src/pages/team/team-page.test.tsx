import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { TeamView } from '@/lib/team/team-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';
import { teamInvite, teamView, teamViewOfPaulo } from '@/test/team';

const PATH = '/app/administracao/usuarios';
let team: TeamView;
let calls: { path: string; method: string; body: unknown }[];

/** Responde a uma ação e guarda o que foi pedido. */
function answer(
  method: 'post' | 'patch' | 'delete',
  path: string,
  reply: () => TeamView | Response,
) {
  server.use(
    http[method](apiUrl(path), async ({ request }) => {
      const text = await request.text();
      calls.push({
        path,
        method,
        body: text ? (JSON.parse(text) as unknown) : null,
      });
      const next = reply();
      if (next instanceof Response) return next;
      team = next;
      return HttpResponse.json(next);
    }),
  );
}

beforeEach(() => {
  team = teamView();
  calls = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  // O jsdom mede tudo com 0, e a tabela viraria cartões.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, 0, 1200, 100),
  );
  server.use(http.get(apiUrl('/team'), () => HttpResponse.json(team)));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const open = (options: Parameters<typeof renderApp>[1] = { as: 'ana' }) =>
  renderApp(PATH, options);
const card = (name: string) =>
  screen.findByRole('article', { name: new RegExp(`^${name}`) });
const press = async (
  user: ReturnType<typeof renderApp>['user'],
  person: string,
  action: string,
) =>
  user.click(
    within(await card(person)).getByRole('button', {
      // O jsdom junta o texto escondido sem o espaço.
      name: new RegExp(`^${action} ?\\(`),
    }),
  );
const full = (): TeamView => ({
  ...teamView(),
  seats: { ...teamView().seats, total: 4 },
});

describe('a lista', () => {
  it('mostra os números, os grupos e o que pede atenção', async () => {
    open();
    expect(await screen.findByText('4 de 5 em uso')).toBeVisible();
    expect(screen.getByText('1 pendente, 1 vencido')).toBeVisible();
    expect(screen.getByText('1 de 4')).toBeVisible();
    for (const name of ['Donos', 'Profissionais', 'Recepção', 'Desativados']) {
      expect(screen.getAllByRole('heading', { name })[0]).toBeVisible();
    }
    expect(
      screen.getByText('Tatiane Moura pediu um convite novo.'),
    ).toBeVisible();
    expect(
      screen.getByRole('switch', { name: /Exigir o 2FA: Donos/ }),
    ).not.toBeChecked();
    expect(
      within(await card('Carla Souza')).getByText(
        /aguardando confirmação: carla.nova@exemplo.com/,
      ),
    ).toBeVisible();
  });

  it('quem não é dono não tem a tela', async () => {
    open({ as: 'fernanda' });
    expect(
      await screen.findByText(/O endereço não existe ou não faz parte/),
    ).toBeVisible();
  });

  it('a falha ao abrir deixa tentar de novo', async () => {
    let fails = true;
    server.use(
      http.get(apiUrl('/team'), () =>
        fails
          ? apiErrorResponse(400, 'VALIDATION_ERROR', 'Não deu.')
          : HttpResponse.json(team),
      ),
    );
    const { user } = open();
    const retry = await screen.findByRole('button', {
      name: 'Tentar de novo',
    });
    fails = false;
    await user.click(retry);
    expect(await card('Ana Lima')).toBeVisible();
  });

  it('a tabela filtra, ordena e fica guardada na conta', async () => {
    const saved = vi.fn<(body: unknown) => void>();
    server.use(
      http.patch(apiUrl('/account/preferences'), async ({ request }) => {
        saved(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = open();
    await card('Ana Lima');
    await user.click(screen.getByRole('button', { name: 'Tabela' }));
    const table = await screen.findByRole('table');
    await waitFor(() =>
      expect(saved).toHaveBeenCalledWith({ teamView: 'TABLE' }),
    );
    expect(within(table).getAllByRole('row')).toHaveLength(8);

    await user.click(screen.getByRole('button', { name: 'Convites (2)' }));
    expect(screen.getByText('2 pessoas na lista')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Desativadas (1)' }));
    expect(screen.getByText('1 pessoa na lista')).toBeVisible();
    expect(screen.getByText(/Desativada em 01\/12\/2026 por/)).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Todas (7)' }));
    await user.click(screen.getByRole('button', { name: /Pessoa/ }));
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Ana Lima');
    expect(rows[2]).toHaveTextContent('Carla Souza');
  });

  it('abre na tabela para quem a escolheu, e explica a outro dono', async () => {
    team = teamViewOfPaulo();
    const { ana } = SESSIONS;
    open({
      session: {
        ...ana,
        user: { ...ana.user, teamView: 'TABLE' },
        clinics: ana.clinics.map((clinic) => ({ ...clinic, isHolder: false })),
      },
    });
    expect(await screen.findByRole('table')).toBeVisible();
    expect(screen.getByText('Você é dono(a), mas não titular.')).toBeVisible();
    expect(
      screen.getByRole('switch', { name: 'Eu também atendo' }),
    ).not.toBeChecked();
  });
});

describe('os números de cima', () => {
  it('dizem "conta ativa" quando só há uma pessoa', async () => {
    server.use(
      http.get(apiUrl('/team'), () =>
        HttpResponse.json({
          ...full(),
          members: full().members.filter(({ isMe }) => isMe),
          invites: [],
        }),
      ),
    );
    open();
    expect(
      await screen.findByText('conta ativa, com login individual'),
    ).toBeInTheDocument();
  });
});

describe('os convites', () => {
  it('reenvia com um clique e pergunta antes de cancelar', async () => {
    answer('post', '/team/invites/castro/resend', () => team);
    answer('delete', '/team/invites/castro', () => ({
      ...team,
      invites: team.invites.filter(({ id }) => id !== 'castro'),
    }));
    const { user } = open();
    await press(user, 'Marina Castro', 'Reenviar convite');
    expect(
      await screen.findByText(/^Convite reenviado para castro@exemplo.com/, {
        selector: 'p',
      }),
    ).toBeInTheDocument();
    await press(user, 'Marina Castro', 'Cancelar convite');
    const asked = () =>
      screen.findByRole('dialog', {
        name: 'Cancelar o convite de Marina Castro?',
      });
    expect(await asked()).toHaveTextContent('A vaga fica livre na hora.');
    await user.click(screen.getByRole('button', { name: 'Manter o convite' }));
    expect(await card('Marina Castro')).toBeInTheDocument();
    expect(calls.map(({ method }) => method)).toEqual(['post']);
    await press(user, 'Marina Castro', 'Cancelar convite');
    await user.click(
      within(await asked()).getByRole('button', { name: 'Cancelar o convite' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('article', { name: 'Marina Castro' }),
      ).toBeNull(),
    );
    expect(calls.map(({ method }) => method)).toEqual(['post', 'delete']);
  });

  it('o novo, a quem pediu, sai do aviso de cima', async () => {
    answer('post', '/team/invites/tatiane/resend', () => ({
      ...team,
      invites: [
        teamInvite({ id: 'tatiane', name: 'Tatiane Moura', role: 'RECEPTION' }),
      ],
    }));
    const { user } = open();
    const panel = (await screen.findByText('Pede sua atenção')).closest(
      'section',
    )!;
    await user.click(within(panel).getByRole('button'));
    await waitFor(() =>
      expect(screen.queryByText('Pede sua atenção')).toBeNull(),
    );
  });

  it('o vencido sem vaga livre abre a janela, e a vaga nova o libera', async () => {
    team = {
      ...full(),
      invites: [
        teamInvite({
          id: 'castro',
          name: 'Marina Castro',
          role: 'PROFESSIONAL',
          isExpired: true,
          takesSeat: false,
        }),
      ],
    };
    answer('post', '/team/seats', () => ({
      ...team,
      seats: { ...team.seats, total: 5 },
    }));
    answer('post', '/team/invites/castro/resend', () => ({
      ...team,
      invites: [
        teamInvite({
          id: 'castro',
          name: 'Marina Castro',
          role: 'PROFESSIONAL',
        }),
      ],
    }));
    const { user } = open();
    await press(user, 'Marina Castro', 'Enviar convite novo');
    const dialog = await screen.findByRole('dialog', {
      name: 'Enviar convite novo para Marina Castro',
    });
    const send = within(dialog).getByRole('button', {
      name: 'Enviar convite novo',
    });
    expect(send).toBeDisabled();
    expect(calls).toEqual([]);
    await user.click(
      within(dialog).getByRole('button', { name: 'Aumentar para 5 vagas' }),
    );
    expect(
      await within(dialog).findByText('Vaga criada: agora são 5 vagas.'),
    ).toBeVisible();
    expect(calls[0].body).toEqual({ seats: 5 });
    await user.click(send);
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(calls).toHaveLength(2);
  });
});

describe('adicionar pessoa', () => {
  const start = async (user: ReturnType<typeof renderApp>['user']) => {
    await user.click(
      await screen.findByRole('button', { name: 'Adicionar pessoa' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Adicionar pessoa',
    });
    return within(dialog);
  };

  it('manda o convite com o papel escolhido', async () => {
    answer('post', '/team/invites', () => team);
    const { user } = open();
    const dialog = await start(user);
    await user.click(dialog.getByRole('button', { name: 'Enviar convite' }));
    expect(await dialog.findByText('Digite o nome.')).toBeVisible();
    expect(dialog.getByText('Digite o e-mail.')).toBeVisible();
    await user.type(dialog.getByLabelText('Nome'), 'Júlia Prado');
    await user.type(
      dialog.getByLabelText('E-mail (será o login)'),
      'Julia@Exemplo.com',
    );
    await user.click(dialog.getByRole('button', { name: /^Dono\(a\)/ }));
    await user.click(dialog.getByRole('checkbox', { name: /^Também atende/ }));
    await user.click(dialog.getByRole('button', { name: 'Enviar convite' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toEqual({
      name: 'Júlia Prado',
      email: 'julia@exemplo.com',
      role: 'OWNER',
      alsoAttends: true,
    });
  });

  it('a senha temporária de quem já tem conta vira convite, sem perder nada', async () => {
    answer('post', '/team/members', () =>
      apiErrorResponse(
        409,
        'EMAIL_HAS_ACCOUNT',
        'Este e-mail já tem conta na DaskClinic. Envie um convite.',
      ),
    );
    const { user } = open();
    const dialog = await start(user);
    await user.type(dialog.getByLabelText('Nome'), 'Júlia Prado');
    await user.type(
      dialog.getByLabelText('E-mail (será o login)'),
      'julia@exemplo.com',
    );
    await user.click(dialog.getByRole('button', { name: /^Recepção/ }));
    await user.click(dialog.getByRole('button', { name: 'Senha temporária' }));
    const create = dialog.getByRole('button', {
      name: 'Criar com senha temporária',
    });
    await user.type(dialog.getByLabelText('Senha temporária'), 'curta');
    await user.click(create);
    expect(
      await dialog.findByText('A senha temporária ainda não segue a política.'),
    ).toBeVisible();
    await user.type(
      dialog.getByLabelText('Senha temporária'),
      'Modelo#2026-nova',
    );
    await user.click(create);
    expect(
      await dialog.findByText(/Este e-mail já tem conta na DaskClinic/),
    ).toBeVisible();
    await user.click(
      dialog.getByRole('button', { name: 'Enviar convite por e-mail' }),
    );
    expect(dialog.getByLabelText('Nome')).toHaveValue('Júlia Prado');
    expect(
      dialog.getByRole('button', { name: 'Enviar convite' }),
    ).toBeEnabled();
    expect(dialog.queryByText(/já tem conta na DaskClinic/)).toBeNull();
  });

  it('outro dono não cria donos nem vagas', async () => {
    team = { ...teamViewOfPaulo(), seats: full().seats };
    const { user } = open();
    const dialog = await start(user);
    expect(dialog.getByRole('button', { name: /^Dono\(a\)/ })).toBeDisabled();
    expect(dialog.getByText('Sem vaga livre.')).toBeVisible();
    expect(dialog.queryByRole('button', { name: /Aumentar/ })).toBeNull();
    expect(
      dialog.getByRole('button', { name: 'Enviar convite' }),
    ).toBeDisabled();
    await user.click(dialog.getByRole('button', { name: /^Recepção/ }));
    expect(
      dialog.getByRole('button', { name: 'Enviar convite' }),
    ).toBeEnabled();
  });

  it('a vaga que acabou no meio aparece no bloco, e não como erro', async () => {
    answer('post', '/team/invites', () => {
      team = full();
      return apiErrorResponse(409, 'NO_FREE_SEAT', 'Sem vaga livre.', {
        details: { used: 4, seats: 4 },
      });
    });
    const { user } = open();
    const dialog = await start(user);
    await user.type(dialog.getByLabelText('Nome'), 'Júlia Prado');
    await user.type(
      dialog.getByLabelText('E-mail (será o login)'),
      'julia@exemplo.com',
    );
    await user.click(dialog.getByRole('button', { name: 'Enviar convite' }));
    expect(
      await dialog.findByText('Sem vaga livre: 4 de 4 em uso.'),
    ).toBeVisible();
    expect(dialog.getByLabelText('Nome')).toHaveValue('Júlia Prado');
  });
});

describe('as pessoas', () => {
  it('edita só o que mudou, com a senha', async () => {
    let refuse = true;
    answer('patch', '/team/members/carla', () =>
      refuse
        ? apiErrorResponse(400, 'INVALID_PASSWORD', 'Senha atual incorreta.')
        : team,
    );
    answer('delete', '/team/members/carla/email-change', () => team);
    const { user } = open();
    await press(user, 'Carla Souza', 'Editar dados');
    const dialog = within(
      await screen.findByRole('dialog', {
        name: 'Editar dados de Carla Souza',
      }),
    );
    const save = dialog.getByRole('button', { name: 'Salvar' });
    expect(save).toBeDisabled();
    await user.click(dialog.getByRole('button', { name: 'Cancelar a troca' }));
    await waitFor(() =>
      expect(dialog.queryByText(/aguardando confirmação/)).toBeNull(),
    );

    const phone = dialog.getByLabelText('Celular');
    await user.clear(phone);
    await user.type(phone, '11911112222');
    await user.click(save);
    expect(
      await dialog.findByText('Digite a sua senha para confirmar.'),
    ).toBeVisible();
    const password = dialog.getByLabelText('Sua senha, para confirmar');
    await user.type(password, 'errada');
    await user.click(save);
    expect(await dialog.findByText('Senha incorreta.')).toBeVisible();
    refuse = false;
    await user.click(save);
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /Editar dados/ })).toBeNull(),
    );
    expect(calls.at(-1)?.body).toEqual({
      password: 'errada',
      phone: '11911112222',
    });
  });

  it('corrige o e-mail de um convite, que sai de novo', async () => {
    answer('patch', '/team/invites/castro', () => team);
    const { user } = open();
    await press(user, 'Marina Castro', 'Editar dados');
    const dialog = within(
      await screen.findByRole('dialog', {
        name: 'Editar dados de Marina Castro',
      }),
    );
    expect(dialog.queryByLabelText('Celular')).toBeNull();
    const email = dialog.getByLabelText('E-mail de acesso');
    await user.clear(email);
    await user.type(email, 'certo@exemplo.com');
    expect(dialog.getByText(/cancela o link anterior/)).toBeVisible();
    await user.type(
      dialog.getByLabelText('Sua senha, para confirmar'),
      'senha',
    );
    await user.click(dialog.getByRole('button', { name: 'Salvar' }));
    await waitFor(() =>
      expect(calls[0]?.body).toEqual({
        password: 'senha',
        email: 'certo@exemplo.com',
      }),
    );
  });

  it('muda o papel, e a recusa fica na janela', async () => {
    let refuse = true;
    answer('post', '/team/members/lucas/role', () =>
      refuse ? apiErrorResponse(409, 'CONFLICT', 'A equipe mudou.') : team,
    );
    const { user } = open();
    await press(user, 'Lucas Pereira', 'Mudar papel');
    const dialog = within(
      await screen.findByRole('dialog', {
        name: 'Mudar o papel de Lucas Pereira',
      }),
    );
    const confirm = dialog.getByRole('button', { name: 'Mudar papel' });
    expect(confirm).toBeDisabled();
    await user.click(dialog.getByRole('button', { name: /^Profissional/ }));
    expect(dialog.getByText(/passa a ocupar uma vaga/)).toBeVisible();
    await user.click(confirm);
    expect(await dialog.findByText('A equipe mudou.')).toBeVisible();
    refuse = false;
    await user.click(confirm);
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: /Mudar o papel/ }),
      ).toBeNull(),
    );
    expect(calls.at(-1)?.body).toEqual({ role: 'PROFESSIONAL' });
  });

  it.each([
    [
      'Carla Souza',
      'Desativar',
      'Desativar agora',
      '/team/members/carla/deactivate',
    ],
    [
      'Marina Torres',
      'Reativar',
      'Reativar',
      '/team/members/marina/reactivate',
    ],
  ])('%s: %s', async (name, action, confirm, path) => {
    answer('post', path, () => team);
    const { user } = open();
    await press(user, name, action);
    const dialog = within(
      await screen.findByRole('dialog', { name: `${action} ${name}?` }),
    );
    await user.click(dialog.getByRole('button', { name: confirm }));
    await waitFor(() => expect(calls).toHaveLength(1));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: `${action} ${name}?` }),
      ).toBeNull(),
    );
  });

  it('define outra senha temporária e desliga o 2FA', async () => {
    answer('post', '/team/members/lucas/temp-password', () => team);
    answer('post', '/team/members/carla/two-factor/disable', () => team);
    const { user } = open();
    await press(user, 'Lucas Pereira', 'Definir outra senha');
    const password = within(
      await screen.findByRole('dialog', {
        name: 'Definir outra senha para Lucas Pereira',
      }),
    );
    await user.type(
      password.getByLabelText('Senha temporária'),
      'Modelo#2026-nova{Enter}',
    );
    await waitFor(() => expect(calls).toHaveLength(1));
    await press(user, 'Carla Souza', 'Desligar o 2FA');
    const twoFactor = within(
      await screen.findByRole('dialog', {
        name: 'Desligar o 2FA de Carla Souza?',
      }),
    );
    await user.type(
      twoFactor.getByLabelText('Sua senha, para confirmar'),
      'minha senha',
    );
    await user.click(twoFactor.getByRole('button', { name: 'Desligar o 2FA' }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls.map(({ body }) => body)).toEqual([
      { tempPassword: 'Modelo#2026-nova' },
      { password: 'minha senha' },
    ]);
  });

  it('"Eu também atendo" mostra as vagas e atualiza a sessão', async () => {
    let asked = 0;
    server.use(
      http.get(apiUrl('/auth/session'), () => {
        asked += 1;
        return HttpResponse.json(SESSIONS.ana);
      }),
    );
    answer('post', '/team/attendance', () => team);
    const { user } = open();
    await user.click(
      within(await card('Ana Lima')).getByRole('switch', {
        name: 'Eu também atendo',
      }),
    );
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Deixar de atender?' }),
    );
    expect(dialog.getByText('4 de 5')).toBeVisible();
    expect(dialog.getByText('3 de 5')).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Deixar de atender' }));
    await waitFor(() => expect(asked).toBeGreaterThan(0));
    expect(calls[0].body).toEqual({ alsoAttends: false });
  });
});

describe('exigir o 2FA', () => {
  const rule = {
    role: 'RECEPTION' as const,
    since: new Date().toISOString(),
    byName: 'Ana Lima',
  };
  const toggle = (name: string) =>
    screen.findByRole('switch', { name: `Exigir o 2FA: ${name}` });

  it('mostra quem é afetado, pede a senha e liga', async () => {
    answer('post', '/team/two-factor-requirement', () =>
      teamView({ twoFactorRequirements: [rule] }),
    );
    server.use(
      http.get(apiUrl('/auth/session'), () => HttpResponse.json(SESSIONS.ana)),
    );
    const { user } = open();
    await user.click(await toggle('Recepção'));
    const dialog = within(
      await screen.findByRole('dialog', {
        name: 'Exigir o 2FA para a recepção?',
      }),
    );
    expect(dialog.getByText('Ainda não têm o 2FA (2)')).toBeVisible();
    expect(
      dialog.getByText('Convite vencido: configura se aceitar um convite novo'),
    ).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Continuar' }));
    expect(calls).toEqual([]);

    await user.click(dialog.getByRole('button', { name: 'Exigir o 2FA' }));
    expect(
      await dialog.findByText('Digite a sua senha para confirmar.'),
    ).toBeVisible();
    await user.type(
      dialog.getByLabelText('Sua senha, para confirmar'),
      'Modelo#2026',
    );
    await user.click(dialog.getByRole('button', { name: 'Exigir o 2FA' }));
    await waitFor(async () => expect(await toggle('Recepção')).toBeChecked());
    expect(calls).toEqual([
      {
        path: '/team/two-factor-requirement',
        method: 'post',
        body: { role: 'RECEPTION', required: true, password: 'Modelo#2026' },
      },
    ]);
    expect(
      within(await card('Lucas Pereira')).getByText('2FA exigido'),
    ).toBeVisible();
    expect(
      screen.getByText('exigido para a recepção; falta 1 pessoa'),
    ).toBeVisible();
  });

  it('a senha errada fica na janela, e a chave não muda', async () => {
    team = teamView({ twoFactorRequirements: [rule] });
    answer('post', '/team/two-factor-requirement', () =>
      apiErrorResponse(400, 'INVALID_PASSWORD', 'x'),
    );
    const { user } = open();
    await user.click(await toggle('Recepção'));
    const dialog = within(
      await screen.findByRole('dialog', {
        name: 'Deixar de exigir o 2FA para a recepção?',
      }),
    );
    expect(
      dialog.getByText(
        'Lucas Pereira não precisa mais configurar no próximo login.',
      ),
    ).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Continuar' }));
    await user.type(
      dialog.getByLabelText('Sua senha, para confirmar'),
      'errada',
    );
    await user.click(dialog.getByRole('button', { name: 'Deixar de exigir' }));
    expect(await dialog.findByText('Senha incorreta.')).toBeVisible();
    expect(
      screen.getByRole('switch', {
        name: 'Exigir o 2FA: Recepção',
        hidden: true,
      }),
    ).toBeChecked();
  });
});
