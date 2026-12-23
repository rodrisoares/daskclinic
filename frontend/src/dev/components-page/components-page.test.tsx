import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render-app';
import { setViewportWidth } from '@/test/viewport';
import { CATALOG } from './catalog';

const PATH = '/dev/componentes';
/** O salvar de mentira leva quase 1 segundo. */
const WAIT = { timeout: 3000 };
const sectionOf = (title: string) =>
  screen.getByRole('region', { name: title });

// O jsdom não mede nada: sem isto, a tabela apareceria sempre em cartões.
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
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('página de componentes', () => {
  it('abre pelo endereço, sem ninguém no sistema, e volta para a raiz', async () => {
    const { user, path } = renderApp(PATH);
    expect(path()).toBe(PATH);
    expect(document.title).toBe('Componentes · DaskClinic');

    await user.click(screen.getByRole('link', { name: 'Voltar ao sistema' }));
    expect(path()).toBe('/');
  });

  it('abre também com alguém no sistema', () => {
    expect(renderApp(PATH, { as: 'ana' }).path()).toBe(PATH);
  });

  it('cada peça do índice tem a sua seção, e o toque rola até ela', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    const { user, router } = renderApp(PATH);
    const index = screen.getByRole('navigation', { name: 'Peças' });
    expect(new Set(CATALOG.map(({ id }) => id)).size).toBe(CATALOG.length);

    for (const { id, title } of CATALOG) {
      const link = within(index).getByRole('link', { name: title });
      await user.click(link);

      expect(router.state.location.hash).toBe(`#${id}`);
      expect(link).toHaveAttribute('aria-current', 'location');
      expect(scroll.mock.instances.at(-1)).toBe(sectionOf(title));
    }
    // São muitos cliques numa página grande: com a máquina ocupada, passa de 5 s.
  }, 20_000);

  it('as telas para comparar seguem o tema', async () => {
    const { user } = renderApp(PATH);
    const [{ title, light, dark }] = CATALOG;

    expect(sectionOf(title)).toHaveTextContent(light.join(', '));
    await user.click(
      screen.getByRole('button', { name: 'Mudar para o tema escuro' }),
    );
    expect(sectionOf(title)).toHaveTextContent(dark.join(', '));
    expect(sectionOf(title)).not.toHaveTextContent(light.join(', '));
  });
});

describe('peças da página', () => {
  it('o botão mostra que está salvando', async () => {
    const { user } = renderApp(PATH);
    const buttons = within(sectionOf('Botões'));

    await user.click(
      buttons.getByRole('button', { name: 'Mostrar o botão salvando' }),
    );
    expect(
      buttons.getByRole('button', { name: 'Salvando...' }),
    ).toHaveAttribute('aria-disabled', 'true');
    await user.click(buttons.getByRole('button', { name: 'Parar' }));
    expect(buttons.queryByText('Salvando...')).not.toBeInTheDocument();
  });

  it('as escolhas e a chave mudam com o clique', async () => {
    const { user } = renderApp(PATH);
    const group = await screen.findByRole('group', { name: 'Modo de ver' });
    const table = within(group).getByRole('button', { name: 'Tabela' });
    await user.click(table);
    expect(table).toHaveAttribute('aria-pressed', 'true');
    const toggle = screen.getByRole('switch', { name: 'Chave de exemplo' });
    await user.click(toggle);
    expect(toggle).not.toBeChecked();
  });

  it('os campos com erro mostram a mensagem, e ela some quando ficam certos', async () => {
    const { user } = renderApp(PATH);
    const fields = within(sectionOf('Campos'));

    // Os 12 campos têm erro, e só os do meio.
    await waitFor(() => expect(fields.getAllByRole('alert')).toHaveLength(12));
    const [, name] = fields.getAllByLabelText('Nome e sobrenome');
    expect(name).toBeInvalid();

    await user.type(name, 'Juliana Prado');
    await waitFor(() => expect(name).toBeValid());
    expect(fields.getAllByRole('alert')).toHaveLength(11);
  });

  it('os campos desativados não aceitam nada', () => {
    renderApp(PATH);
    const names = within(sectionOf('Campos')).getAllByLabelText(
      'Nome e sobrenome',
    );
    expect(names[2]).toBeDisabled();
    expect(names[2]).toHaveValue('Juliana Prado');
  });

  it('a tabela mostra cada estado e volta do erro', async () => {
    const { user } = renderApp(PATH);
    const table = within(sectionOf('Tabela e cartões'));
    expect(
      table.getByRole('table', { name: 'Agendamentos' }),
    ).toBeInTheDocument();

    await user.click(table.getByRole('button', { name: 'Vazia' }));
    expect(table.getAllByText('Nenhum agendamento aqui')).not.toHaveLength(0);

    await user.click(table.getByRole('button', { name: 'Carregando' }));
    expect(table.getAllByText('Carregando...')).not.toHaveLength(0);

    await user.click(table.getByRole('button', { name: 'Com erro' }));
    await user.click(
      table.getAllByRole('button', { name: 'Tentar de novo' })[0],
    );
    expect(table.getByRole('button', { name: 'Com linhas' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('no celular, a tabela vira cartões', () => {
    renderApp(PATH);
    setViewportWidth(390);
    const table = within(sectionOf('Tabela e cartões'));
    expect(table.queryByRole('table')).not.toBeInTheDocument();
    expect(
      table.getByRole('list', { name: 'Agendamentos' }),
    ).toBeInTheDocument();
  });

  it('a janela mostra o erro do salvar e depois salva', async () => {
    const { user } = renderApp(PATH);
    await user.click(screen.getByRole('button', { name: 'Abrir a janela' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Novo paciente' }),
    );
    await user.type(dialog.getByLabelText('Nome e sobrenome'), 'Paula Nunes');
    await user.type(dialog.getByLabelText('Celular'), '11988881234');
    await user.type(dialog.getByLabelText('Valor'), '10');
    await user.click(dialog.getByRole('switch', { name: 'Falhar ao salvar' }));
    await user.click(dialog.getByRole('button', { name: 'Salvar' }));

    expect(
      await dialog.findByText(
        'Já existe um cadastro com este celular.',
        {},
        WAIT,
      ),
    ).toBeInTheDocument();

    await user.click(dialog.getByRole('switch', { name: 'Falhar ao salvar' }));
    await user.click(dialog.getByRole('button', { name: 'Salvar' }));
    await waitFor(
      () =>
        expect(
          screen.queryByRole('dialog', { name: 'Novo paciente' }),
        ).toBeNull(),
      WAIT,
    );
  });

  it('a pergunta conta a resposta', async () => {
    const { user } = renderApp(PATH);
    const windows = within(sectionOf('Janela, painel, folha e confirmação'));

    await user.click(
      windows.getByRole('button', { name: 'Pergunta de risco' }),
    );
    await user.click(
      await screen.findByRole('button', { name: 'Desativar agora' }),
    );
    expect(await windows.findByText('Confirmou.')).toBeInTheDocument();
  });
});

describe('fora do build', () => {
  it('a conversa com a API busca, recusa o envio grande e mostra a falha', async () => {
    const { user } = renderApp(PATH);
    const section = within(sectionOf('Conversa com a API'));
    expect(await section.findByText(/com o banco no ar/)).toBeVisible();

    await user.click(
      section.getByRole('button', { name: 'Mandar mais de 1 MB' }),
    );
    expect(
      await screen.findAllByText('O envio passou do tamanho máximo permitido.'),
    ).not.toHaveLength(0);
  });

  it('sem conexão, a busca diz isso e volta ao tentar de novo', async () => {
    server.use(http.get(apiUrl('/ping'), () => HttpResponse.error()));
    const { user } = renderApp(PATH);
    const section = within(sectionOf('Conversa com a API'));
    expect(
      await section.findByText(/^Sem conexão com o servidor/, {}, WAIT),
    ).toBeVisible();

    server.resetHandlers();
    await user.click(section.getByRole('button', { name: 'Tentar de novo' }));
    expect(await section.findByText(/com o banco no ar/)).toBeVisible();
  });

  it('a página quebrada de propósito mostra o aviso', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { user } = renderApp(PATH);
    await user.click(screen.getByRole('button', { name: 'Quebrar a página' }));
    expect(
      screen.getByRole('heading', { name: 'Algo deu errado' }),
    ).toBeVisible();
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('só os testes e o import dinâmico do main.tsx usam a pasta dev', () => {
    const files = import.meta.glob<string>('/src/**/*.{ts,tsx}', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const users = Object.entries(files)
      .filter(([path]) => !/^\/src\/(dev|test)\/|\.test\.tsx?$/.test(path))
      .filter(([, code]) => /from\s+['"](@|\.{1,2})\/(.*\/)?dev\//.test(code))
      .map(([path]) => path);

    expect(Object.keys(files)).toContain('/src/main.tsx');
    expect(users).toEqual([]);
  });

  it('marcar um aviso do sino abre a barra, e agir nela a fecha', async () => {
    const { user } = renderApp(PATH);
    const section = within(sectionOf('Avisos do sino'));
    await user.click(section.getByLabelText(/^Selecionar o aviso Estoque/));
    expect(section.getByText('1 aviso selecionado')).toBeVisible();
    await user.click(section.getByRole('button', { name: 'Remover' }));
    await user.click(await screen.findByText('Desfazer'));
    await screen.findByText('Pronto, desfeito.');
    expect(section.queryByText('1 aviso selecionado')).toBeNull();
  });
});
