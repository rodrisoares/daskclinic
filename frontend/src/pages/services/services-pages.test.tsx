import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { ServicesView, ServiceView } from '@/lib/services/services-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { recordCalls } from '@/test/record-calls';
import { outdatedVersion, performer, performerAna } from '@/test/professionals';
import { renderApp } from '@/test/render-app';
import { CATEGORIES, filler, service, servicesView } from '@/test/services';
import { SESSIONS } from '@/test/sessions';
import { sessionIn } from '@/test/subscription';
import { stubResizeObserver } from '@/test/support';
import { setTableWidth } from '@/test/table-size';

const ROOT = '/app/configuracoes/servicos';
let view: ServicesView;
let one: ServiceView;

beforeEach(() => {
  stubResizeObserver();
  Element.prototype.scrollIntoView = vi.fn();
  view = servicesView();
  one = filler();
  server.use(
    http.get(apiUrl('/services'), () => HttpResponse.json(view)),
    http.get(apiUrl('/services/:id'), () => HttpResponse.json(one)),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type User = ReturnType<typeof renderApp>['user'];
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const click = async (user: User, name: string | RegExp) =>
  user.click(await button(name));
const toast = (text: string | RegExp) =>
  screen.findByText(text, { selector: 'p' });

describe('quem vê', () => {
  it.each(['', '/novo', '/preenchimento'])('só dono abre %s', async (path) => {
    renderApp(ROOT + path, { as: 'fernanda' });
    await screen.findByRole('main');
    expect(screen.queryByText('Configurações')).toBeNull();
  });
});

describe('lista', () => {
  const open = (options: Parameters<typeof renderApp>[1] = { as: 'ana' }) =>
    renderApp(ROOT, options);
  const card = (name: string) => screen.findByRole('article', { name });

  it('agrupa os ativos por categoria, com as etiquetas', async () => {
    open();
    const facial = await screen.findByRole('region', { name: 'Facial' });
    expect(within(facial).getByText('1 serviço')).toBeVisible();
    const evaluation = within(await card('Avaliação corporal'));
    expect(evaluation.getByText('Sem valor')).toBeVisible();
    expect(evaluation.getByText('Consulta · avaliação')).toBeVisible();
    expect(evaluation.getByText('Online, sem preço')).toBeVisible();
    expect(
      screen.queryByRole('article', { name: 'Peeling de diamante' }),
    ).toBeNull();
    expect(screen.getByRole('button', { name: 'Ativos (3)' })).toBeVisible();
  });

  it('filtra por situação, categoria e nome', async () => {
    const { user } = open();
    await click(user, 'Inativos (1)');
    expect(
      within(await card('Peeling de diamante')).getByText(
        'Inativo desde 15/09/2026',
      ),
    ).toBeVisible();
    await click(user, 'Corporal');
    expect(
      screen.getByText('Nenhum serviço inativo com esses filtros.'),
    ).toBeVisible();
    await click(user, 'Todos');
    expect(screen.getAllByRole('article')).toHaveLength(1);
    await click(user, 'Todas');
    await user.type(screen.getByLabelText('Buscar serviço'), 'LIMPEZA');
    expect(screen.getAllByRole('article')).toHaveLength(1);
    await user.type(screen.getByLabelText('Buscar serviço'), 'x');
    expect(
      screen.getByText('Nenhum serviço encontrado com esses filtros.'),
    ).toBeVisible();
    // Só as categorias com serviço entram no filtro.
    expect(screen.queryByRole('button', { name: 'Capilar' })).toBeNull();
  });

  it('sem nenhum serviço, diz isso e não filtra por categoria', async () => {
    view = servicesView({ services: [] });
    open();
    expect(
      await screen.findByText('Nenhum serviço cadastrado ainda.'),
    ).toBeVisible();
    expect(
      screen.queryByRole('group', { name: 'Filtrar por categoria' }),
    ).toBeNull();
    expect(screen.getAllByText('0 ativos')).toHaveLength(5);
  });

  it('inativa depois de mostrar o que continua valendo', async () => {
    const { calls, answer } = recordCalls();
    answer('patch', '/services/limpeza', () =>
      service({ isActive: false, showOnline: false }),
    );
    const { user } = open();
    await user.click(
      within(await card('Limpeza de pele')).getByRole('button', {
        name: /Inativar/,
      }),
    );
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Inativar Limpeza de pele?' }),
    );
    expect(dialog.getByText(/aparece no link público/)).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Inativar serviço' }));
    await toast(/Limpeza de pele inativado\. Nada marcado/);
    expect(calls).toEqual([
      { path: '/services/limpeza', body: { isActive: false } },
    ]);
  });

  it('a falha ao inativar fica na janela', async () => {
    server.use(
      http.patch(apiUrl('/services/limpeza'), () =>
        apiErrorResponse(500, 'INTERNAL_ERROR', 'Deu errado.'),
      ),
    );
    const { user } = open();
    await user.click(
      within(await card('Limpeza de pele')).getByRole('button', {
        name: /Inativar/,
      }),
    );
    await click(user, 'Inativar serviço');
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByRole('alert')).toBeVisible();
    expect(
      dialog.getByRole('button', { name: 'Inativar serviço' }),
    ).toBeEnabled();
  });

  it('reativa num clique e lembra do link', async () => {
    const { calls, answer } = recordCalls();
    answer('patch', '/services/diamante', () =>
      service({ id: 'diamante', name: 'Peeling de diamante' }),
    );
    const { user } = open();
    await click(user, 'Inativos (1)');
    await click(user, /Reativar.*Peeling de diamante/);
    await toast(/ligue "Aparece no link público"/);
    expect(calls[0].body).toEqual({ isActive: true });
  });

  it('em tabela, guarda a escolha e ordena', async () => {
    setTableWidth();
    const { calls, answer } = recordCalls();
    answer(
      'patch',
      '/account/preferences',
      () => new Response(null, { status: 204 }),
    );
    view = servicesView({
      services: [
        service({ id: 'b', name: 'B', priceCents: 100 }),
        service({ id: 'a', name: 'A', priceCents: 200, suggestedSessions: 3 }),
      ],
    });
    const { user } = open();
    await click(user, 'Tabela');
    const table = within(
      await screen.findByRole('table', { name: 'Serviços de Facial' }),
    );
    const names = () =>
      table.getAllByRole('rowheader').map((cell) => cell.textContent);
    expect(names()[0]).toMatch(/^B/);
    await user.click(table.getByRole('button', { name: /^Serviço/ }));
    expect(names()[0]).toMatch(/^A/);
    await user.click(table.getByRole('button', { name: /^Preço padrão/ }));
    expect(names()[0]).toMatch(/^B/);
    expect(table.getByText(/3 sessões sugeridas/)).toBeVisible();
    await waitFor(() =>
      expect(calls).toEqual([
        { path: '/account/preferences', body: { servicesView: 'TABLE' } },
      ]),
    );
  });

  it('abre em tabela para quem escolheu assim', async () => {
    setTableWidth();
    const { ana } = SESSIONS;
    open({ session: { ...ana, user: { ...ana.user, servicesView: 'TABLE' } } });
    expect(await screen.findAllByRole('table')).toHaveLength(3);
  });

  it('em somente leitura, mostra tudo e trava os botões', async () => {
    open({ session: sessionIn('READ_ONLY') });
    await card('Limpeza de pele');
    expect(screen.queryByRole('link', { name: 'Novo serviço' })).toBeNull();
    expect(await button('Novo serviço')).toHaveAttribute('aria-disabled');
    expect(await button(/Inativar.*Limpeza de pele/)).toHaveAttribute(
      'aria-disabled',
    );
  });

  describe('categorias', () => {
    const rename = async (user: User, from: string, to: string) => {
      const input = await screen.findByLabelText(`Nome da categoria ${from}`);
      await user.clear(input);
      if (to) await user.type(input, to);
    };

    it('manda só os nomes mudados', async () => {
      const { calls, answer } = recordCalls();
      answer('patch', '/service-categories', () => {
        view = servicesView({
          categories: [
            { id: 'cat-facial', name: 'Rosto' },
            ...CATEGORIES.slice(1),
          ],
        });
        return view;
      });
      const { user } = open();
      await click(user, 'Renomear categorias');
      await rename(user, 'Facial', '  Rosto ');
      await click(user, 'Salvar nomes');
      await toast(/Categorias salvas/);
      expect(calls[0].body).toEqual({
        categories: [{ id: 'cat-facial', name: 'Rosto' }],
      });
      expect(
        await screen.findByRole('region', { name: 'Rosto' }),
      ).toBeVisible();
    });

    it('sem mudar nada, só fecha', async () => {
      const { user } = open();
      await click(user, 'Renomear categorias');
      await click(user, 'Salvar nomes');
      expect(await button('Renomear categorias')).toHaveFocus();
    });

    it('recusa o nome vazio e o repetido, sem ligar para acentos', async () => {
      const { user } = open();
      await click(user, 'Renomear categorias');
      await rename(user, 'Facial', '');
      await rename(user, 'Outros', 'INJETAVEIS');
      await click(user, 'Salvar nomes');
      expect(screen.getByText('Escreva o nome da categoria.')).toBeVisible();
      expect(
        screen.getByText('Já existe uma categoria com esse nome.'),
      ).toBeVisible();
      expect(screen.getByLabelText('Nome da categoria Facial')).toHaveFocus();
    });

    it('mostra no campo a recusa da API', async () => {
      server.use(
        http.patch(apiUrl('/service-categories'), () =>
          apiErrorResponse(409, 'NAME_TAKEN', 'Nome repetido.', {
            fields: {
              'cat-facial': ['Já existe uma categoria com esse nome.'],
            },
          }),
        ),
      );
      const { user } = open();
      await click(user, 'Renomear categorias');
      await rename(user, 'Facial', 'Rosto');
      await click(user, 'Salvar nomes');
      expect(
        await screen.findByText('Já existe uma categoria com esse nome.'),
      ).toBeVisible();
      expect(screen.getByLabelText('Nome da categoria Facial')).toHaveValue(
        'Rosto',
      );
    });

    it('cancela na hora quando nada mudou', async () => {
      const { user } = open();
      await click(user, 'Renomear categorias');
      await click(user, 'Cancelar');
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(await button('Renomear categorias')).toHaveFocus();
    });

    it('o clique duplo não reabre nem fecha a edição', async () => {
      const { user } = open();
      await click(user, 'Renomear categorias');
      const second = { detail: 2 };
      fireEvent.click(await button('Salvar nomes'), second);
      fireEvent.click(await button('Cancelar'), second);
      expect(await button('Salvar nomes')).toBeVisible();
      await click(user, 'Cancelar');
      fireEvent.click(await button('Renomear categorias'), second);
      expect(screen.queryByRole('button', { name: 'Salvar nomes' })).toBeNull();
    });

    it('ao cancelar com um nome mudado, pergunta antes de perder', async () => {
      const { user } = open();
      await click(user, 'Renomear categorias');
      await rename(user, 'Facial', 'Rosto');
      await click(user, 'Cancelar');
      await screen.findByRole('alertdialog');
      await click(user, 'Continuar editando');
      expect(
        await screen.findByLabelText('Nome da categoria Facial'),
      ).toHaveValue('Rosto');

      await click(user, 'Cancelar');
      await click(user, 'Descartar');
      await click(user, 'Renomear categorias');
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(screen.getByLabelText('Nome da categoria Facial')).toHaveValue(
        'Facial',
      );
    });

    it('pergunta antes de sair com um nome não salvo', async () => {
      const { user, path } = open();
      await click(user, 'Renomear categorias');
      await rename(user, 'Facial', 'Rosto');
      await user.click(screen.getByRole('link', { name: 'Novo serviço' }));
      await screen.findByRole('alertdialog');
      expect(path()).toBe(ROOT);
    });
  });
});

const REVIEW = 'Ver o que muda e salvar';
const link = () =>
  screen.findByRole('switch', { name: 'Aparece no link público' });

describe('serviço novo', () => {
  const open = () => renderApp(`${ROOT}/novo`, { as: 'ana' });

  it('diz o que falta e cria com os passos', async () => {
    const { calls, answer } = recordCalls();
    answer('post', '/services', () => one);
    const { user, path } = open();
    expect(
      await screen.findByText('Serviço novo, ainda não salvo'),
    ).toBeVisible();
    expect(
      screen.getByText('Dê um nome ao serviço para salvar.'),
    ).toBeVisible();
    await user.type(screen.getByLabelText('Nome'), 'Preenchimento labial');
    expect(
      screen.getByText('Informe o preço padrão para salvar.'),
    ).toBeVisible();
    await user.type(screen.getByLabelText('Preço padrão'), '1350');
    await click(user, 'Adicionar o primeiro passo');
    const protocol = within(
      await screen.findByRole('dialog', { name: 'Editar protocolo' }),
    );
    await user.type(protocol.getByLabelText('Passo 1'), 'Conferir.');
    await user.click(
      protocol.getByRole('button', { name: 'Salvar protocolo' }),
    );
    await toast(/salvo quando você criar/);
    await click(user, REVIEW);
    const review = within(
      await screen.findByRole('dialog', { name: 'Antes de criar, confira' }),
    );
    expect(review.getByText('1 passo')).toBeVisible();
    await user.click(review.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(path()).toBe(`${ROOT}/preenchimento`));
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toMatchObject({
      name: 'Preenchimento labial',
      categoryId: 'cat-facial',
      kind: 'PROCEDURE',
      consultationKind: null,
      durationMinutes: 60,
      priceCents: 135000,
      showOnline: false,
      protocolSteps: [{ text: 'Conferir.' }],
    });
  });

  it('a avaliação liga o link, até a pessoa mexer na chave', async () => {
    const { user } = open();
    await click(user, 'Consulta');
    expect(await link()).toBeChecked();
    await click(user, 'Retorno');
    expect(await link()).not.toBeChecked();
    await click(user, 'Avaliação');
    expect(await link()).toBeChecked();
    await user.click(await link());
    await click(user, 'Retorno');
    await click(user, 'Avaliação');
    expect(await link()).not.toBeChecked();
  });

  it('inativo não aparece no link, e a chave volta com ele', async () => {
    const { user } = open();
    await click(user, 'Consulta');
    await user.click(screen.getByRole('switch', { name: 'Serviço ativo' }));
    expect(await link()).not.toBeChecked();
    expect(await link()).toBeDisabled();
    await user.click(screen.getByRole('switch', { name: 'Serviço ativo' }));
    expect(await link()).toBeChecked();
  });

  it('mostra no campo o nome repetido', async () => {
    server.use(
      http.post(apiUrl('/services'), () =>
        apiErrorResponse(409, 'NAME_TAKEN', 'Nome repetido.', {
          fields: { name: ['Já existe um serviço com esse nome.'] },
        }),
      ),
    );
    const { user } = open();
    await user.type(await screen.findByLabelText('Nome'), 'Limpeza de pele');
    await user.type(screen.getByLabelText('Preço padrão'), '10');
    await click(user, REVIEW);
    await click(user, 'Salvar');
    expect(
      await screen.findByText('Já existe um serviço com esse nome.'),
    ).toBeVisible();
    await waitFor(() => expect(screen.getByLabelText('Nome')).toHaveFocus());
  });

  it('sai sem perguntar quando nada foi preenchido', async () => {
    const { user, path } = open();
    await user.click(
      await screen.findByRole('link', { name: 'Voltar para Serviços' }),
    );
    await waitFor(() => expect(path()).toBe(ROOT));
  });

  it('pergunta antes de sair com algo preenchido', async () => {
    const { user, path } = open();
    await user.type(await screen.findByLabelText('Nome'), 'A');
    await user.click(
      screen.getByRole('link', { name: 'Voltar para Serviços' }),
    );
    expect(await screen.findByRole('alertdialog')).toBeVisible();
    expect(path()).toBe(`${ROOT}/novo`);
  });
});

describe('um serviço', () => {
  const open = (options: Parameters<typeof renderApp>[1] = { as: 'ana' }) =>
    renderApp(`${ROOT}/preenchimento`, options);

  it('mostra o que está salvo e o tempo na agenda', async () => {
    open();
    expect(await screen.findByLabelText('Nome')).toHaveValue(
      'Preenchimento labial',
    );
    expect(screen.getByLabelText('Preço padrão')).toHaveValue('1.350,00');
    expect(screen.getByText(/Do minuto 25 ao 45/)).toBeVisible();
    expect(
      screen.getByText('3 passos · Atualizado em 02/12/2026 por Ana Lima'),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: REVIEW })).toBeNull();
    expect(screen.getAllByText('Em breve').length).toBeGreaterThanOrEqual(4);
  });

  it('manda só o que mudou', async () => {
    const { calls, answer } = recordCalls();
    answer('patch', '/services/preenchimento', () => {
      one = filler({ durationMinutes: 75 });
      return one;
    });
    const { user } = open();
    const duration = await screen.findByLabelText('Duração padrão');
    await user.clear(duration);
    await user.type(duration, '075x');
    expect(duration).toHaveValue('75');
    await click(user, REVIEW);
    expect(await screen.findByText(/mantêm a duração antiga/)).toBeVisible();
    await click(user, 'Salvar');
    await toast(/Serviço salvo/);
    expect(calls[0].body).toEqual({ durationMinutes: 75 });
    expect(screen.queryByRole('button', { name: REVIEW })).toBeNull();
  });

  it('confere a espera antes de abrir a janela', async () => {
    const { user } = open();
    const wait = await screen.findByLabelText('Espera dura');
    await user.clear(wait);
    await user.type(wait, '50');
    await click(user, REVIEW);
    expect(await screen.findByText(/precisa caber nos 60 min/)).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('na consulta, esconde o protocolo e avisa que ele fica guardado', async () => {
    const { user } = open();
    await click(user, 'Consulta');
    expect(screen.queryByText('Protocolo da clínica')).toBeNull();
    // O link é do que está salvo: o tipo não mexe nele.
    expect(await link()).not.toBeChecked();
    await click(user, REVIEW);
    expect(
      await screen.findByText(/ficam guardados, escondidos/),
    ).toBeVisible();
  });

  it('na consulta que volta a procedimento, o protocolo espera o tipo salvo', async () => {
    one = filler({ kind: 'CONSULTATION', consultationKind: 'OTHER' });
    const { user } = open();
    await click(user, 'Procedimento');
    expect(await button('Editar protocolo')).toBeDisabled();
    expect(screen.getByText(/Salve a mudança de tipo/)).toBeVisible();
  });

  it('avisa o que usa o serviço ao desligar "Serviço ativo"', async () => {
    one = filler({ usage: { futureAppointments: 2, soldPackages: 0 } });
    const { user } = open();
    await user.click(
      await screen.findByRole('switch', { name: 'Serviço ativo' }),
    );
    expect(screen.getByText(/2 agendamentos futuros e nenhum/)).toBeVisible();
  });

  it('um endereço que não existe mostra a página não encontrada', async () => {
    server.use(
      http.get(apiUrl('/services/:id'), () =>
        apiErrorResponse(404, 'NOT_FOUND', 'Não encontrado.'),
      ),
    );
    open();
    expect(await screen.findByText(/não encontrada/i)).toBeVisible();
  });

  it('em somente leitura, nada muda', async () => {
    open({ session: sessionIn('READ_ONLY') });
    expect(await screen.findByLabelText('Nome')).toBeDisabled();
    expect(await link()).toBeDisabled();
  });

  describe('protocolo', () => {
    const edit = async (user: User) => {
      await click(user, 'Editar protocolo');
      return within(
        await screen.findByRole('dialog', { name: 'Editar protocolo' }),
      );
    };

    it('ordena, remove, acrescenta e salva na hora', async () => {
      const { calls, answer } = recordCalls();
      answer('put', '/services/preenchimento/protocol', () => one);
      const { user } = open();
      const dialog = await edit(user);
      expect(dialog.getByLabelText('Passo 3')).toBeVisible();
      await user.click(
        dialog.getByRole('button', { name: 'Descer o passo 1' }),
      );
      await user.click(
        dialog.getByRole('button', { name: 'Remover o passo 3' }),
      );
      await user.click(dialog.getByRole('button', { name: 'Adicionar passo' }));
      await waitFor(() =>
        expect(dialog.getByLabelText('Passo 3')).toHaveFocus(),
      );
      await user.keyboard('Novo passo');
      await user.click(
        dialog.getByRole('button', { name: 'Salvar protocolo' }),
      );
      await toast(/Protocolo salvo/);
      expect(calls[0].body).toEqual({
        steps: [
          { id: 'p2', text: 'Fotografar os lábios.' },
          { id: 'p1', text: 'Conferir a anamnese.' },
          { text: 'Novo passo' },
        ],
      });
    });

    it('não salva um passo vazio', async () => {
      const { user } = open();
      const dialog = await edit(user);
      await user.click(dialog.getByRole('button', { name: 'Adicionar passo' }));
      await user.click(
        dialog.getByRole('button', { name: 'Salvar protocolo' }),
      );
      expect(
        dialog.getByText('Preencha ou remova o passo 4 para salvar.'),
      ).toBeVisible();
    });

    it('sem mudança, só fecha', async () => {
      const { user } = open();
      const dialog = await edit(user);
      await user.click(
        dialog.getByRole('button', { name: 'Salvar protocolo' }),
      );
      await toast('Nada mudou no protocolo.');
    });

    it('o passo que fica recebe o foco, mesmo que já o tenha recebido', async () => {
      const { user } = open();
      const dialog = await edit(user);
      await user.click(dialog.getByRole('button', { name: 'Adicionar passo' }));
      await waitFor(() =>
        expect(dialog.getByLabelText('Passo 4')).toHaveFocus(),
      );
      await user.click(
        dialog.getByRole('button', { name: 'Remover o passo 3' }),
      );
      await waitFor(() =>
        expect(dialog.getByLabelText('Passo 3')).toHaveFocus(),
      );
    });

    it('sem nenhum passo, explica o que isso muda', async () => {
      const { user } = open();
      const dialog = await edit(user);
      for (let left = 3; left > 0; left -= 1) {
        await user.click(
          dialog.getByRole('button', { name: 'Remover o passo 1' }),
        );
      }
      expect(dialog.getByText(/Nenhum passo ainda/)).toBeVisible();
      expect(
        dialog.getByRole('button', { name: 'Adicionar passo' }),
      ).toHaveFocus();
    });

    it('pergunta antes de fechar com passos mudados', async () => {
      const { user } = open();
      const dialog = await edit(user);
      await user.type(dialog.getByLabelText('Passo 1'), '!');
      await user.click(dialog.getByRole('button', { name: 'Cancelar' }));
      expect(await screen.findByRole('alertdialog')).toBeVisible();
    });

    it('a falha fica na janela, com o texto digitado', async () => {
      server.use(
        http.put(apiUrl('/services/preenchimento/protocol'), () =>
          apiErrorResponse(500, 'INTERNAL_ERROR', 'Deu errado.'),
        ),
      );
      const { user } = open();
      const dialog = await edit(user);
      await user.type(dialog.getByLabelText('Passo 1'), '!');
      await user.click(
        dialog.getByRole('button', { name: 'Salvar protocolo' }),
      );
      expect(await dialog.findByRole('alert')).toBeVisible();
      expect(dialog.getByLabelText('Passo 1')).toHaveValue(
        'Conferir a anamnese.!',
      );
    });
  });
});

describe('quem realiza e as versões', () => {
  const people = [
    performerAna(),
    performer({ priceCents: 120000, version: outdatedVersion() }),
  ];
  const open = () => {
    one = filler({ professionals: people });
    return renderApp(`${ROOT}/preenchimento`, { as: 'ana' });
  };

  it('manda só quem mudou', async () => {
    const { calls, answer } = recordCalls();
    answer('patch', '/services/preenchimento', () => one);
    const { user } = open();
    const duration = await screen.findByLabelText(
      'Duração própria de Dra. Ana Lima',
    );
    expect(
      screen.getByLabelText('Preço próprio de Dra. Carla Souza'),
    ).toHaveValue('1.200,00');
    await user.type(duration, '40');
    expect(screen.getByText(/A espera precisa caber/)).toBeVisible();
    expect(
      screen.getByText('Corrija a duração de Dra. Ana Lima para salvar.'),
    ).toBeVisible();
    await user.clear(duration);
    await user.type(duration, '75');
    await user.click(screen.getByRole('checkbox', { name: /Dra. Carla/ }));
    await click(user, REVIEW);
    await click(user, 'Salvar');
    await toast(/^Serviço salvo/);
    expect(calls[0].body).toEqual({
      professionals: [
        { id: 'pro-ana', performs: true, durationMinutes: 75 },
        { id: 'pro-carla', performs: false },
      ],
    });
  });

  it('sem ninguém marcado, só avisa', async () => {
    one = filler({ professionals: [performer({ performs: false })] });
    renderApp(`${ROOT}/preenchimento`, { as: 'ana' });
    expect(await screen.findByText(/^Ninguém marcado/)).toBeVisible();
  });

  it('abre a versão, edita e salva', async () => {
    const { calls, answer } = recordCalls();
    answer('put', '/services/preenchimento/versions/pro-carla', () => one);
    const { user } = open();
    await click(user, /^Ver versão\s*de Dra. Carla/);
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Versão de Dra. Carla Souza' }),
    );
    expect(
      dialog.getByText('1 passo diferente do protocolo da clínica.'),
    ).toBeVisible();
    await click(user, 'Editar a versão de Dra. Carla');
    const step = await screen.findByLabelText('Passo 2');
    expect(screen.getByText('Diferente da clínica')).toBeVisible();
    await user.clear(step);
    await user.type(step, 'Fotografar os lábios.');
    expect(screen.queryByText('Diferente da clínica')).toBeNull();
    await click(user, 'Salvar a versão de Dra. Carla');
    await toast(/^Versão de Dra. Carla Souza salva/);
    expect(calls[0].body).toMatchObject({
      steps: [{ id: 'v1' }, { id: 'v2', text: 'Fotografar os lábios.' }, {}],
    });
  });

  it('ao mudar o protocolo, diz quem recebe o aviso', async () => {
    const { user } = open();
    await click(user, 'Editar protocolo');
    expect(
      await screen.findByText(/^Ao salvar, Dra. Carla Souza, com versão/),
    ).toBeVisible();
  });
});
