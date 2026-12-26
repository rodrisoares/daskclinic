import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { PatientsList } from '@/lib/patients/patients-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import {
  patientRow,
  patientsList,
  patientView,
  quickRow,
  suggestion,
} from '@/test/patients';
import { recordCalls } from '@/test/record-calls';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';
import { sessionIn } from '@/test/subscription';
import { viewedSession } from '@/test/support';
import { setTableWidth } from '@/test/table-size';
import { setViewportWidth } from '@/test/viewport';

const ROOT = '/app/pacientes';
let list: PatientsList;
let queries: Record<string, string>[];

beforeEach(() => {
  setTableWidth();
  Element.prototype.scrollIntoView = vi.fn();
  list = patientsList();
  queries = [];
  server.use(
    http.get(apiUrl('/patients'), ({ request }) => {
      queries.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json(list);
    }),
    http.get(apiUrl('/patients/suggestions'), () =>
      HttpResponse.json({ patients: [suggestion()] }),
    ),
    http.post(apiUrl('/patients/check'), () =>
      HttpResponse.json({ phoneOwners: [], cpfOwner: null }),
    ),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Options = Parameters<typeof renderApp>[1];
const open = (options: Options = { as: 'ana' }, path = ROOT) =>
  renderApp(path, options);
const table = () =>
  screen.findByRole('table', { name: 'Pacientes da clínica' });
const toast = (text: string | RegExp) =>
  screen.findByText(text, { selector: 'p' });
const lastQuery = () => queries.at(-1);
const withPreview = {
  ...SESSIONS.ana,
  user: { ...SESSIONS.ana.user, patientsView: 'PREVIEW' as const },
};

describe('lista', () => {
  it('mostra as contagens, o possível duplicado e as etiquetas', async () => {
    open();
    const rows = within(await table());
    expect(screen.getByText('3 ativos · 1 inativo')).toBeVisible();
    expect(
      screen.getByText(/têm o mesmo celular, \(11\) 98765-4321\./),
    ).toBeVisible();
    expect(rows.getByText('Alergia: lidocaína')).toBeVisible();
    expect(rows.getByText('Menor · 16 anos')).toBeVisible();
    expect(rows.getByText('(11) 93345-7781')).toBeVisible();
    expect(rows.getByRole('link', { name: 'Juliana Prado' })).toHaveAttribute(
      ...['href', '/app/pacientes/juliana'],
    );
    expect(screen.getByText('Mostrando 3 de 3 pacientes ativos')).toBeVisible();
    expect(
      screen.getByRole('button', { name: /Importar planilha/ }),
    ).toBeDisabled();
  });

  it('o profissional só consulta', async () => {
    list = patientsList({
      summary: { ...list.summary, duplicates: null },
    });
    open({ as: 'carla' });
    const rows = within(await table());
    expect(rows.queryByRole('columnheader', { name: 'Ações' })).toBeNull();
    expect(rows.queryByText('Saldo pendente')).toBeNull();
    for (const name of [/Novo paciente/, /Juntar/, /Editar/]) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(screen.queryByRole('link', { name: /incompletos/ })).toBeNull();
  });

  it('a recepção cadastra, mas não junta nem importa', async () => {
    open({ as: 'fernanda' });
    await table();
    expect(screen.getByRole('button', { name: 'Novo paciente' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /Juntar/ })).toBeNull();
  });

  it('filtra, ordena e limpa pela API', async () => {
    const { user, router } = open();
    await table();
    await user.click(screen.getByRole('button', { name: 'Todos' }));
    await user.click(screen.getByRole('button', { name: /Cadastros incomp/ }));
    await user.click(screen.getByRole('button', { name: /de dezembro/ }));
    await user.selectOptions(screen.getByLabelText('Origem'), 'GOOGLE');
    await user.selectOptions(screen.getByLabelText('Etiqueta'), 'VIP');
    await user.click(screen.getByRole('button', { name: /Idade/ }));
    await user.type(
      screen.getByLabelText('Buscar na lista de pacientes'),
      'paula',
    );
    await waitFor(() =>
      expect(lastQuery()).toEqual({
        ...{ search: 'paula', situation: 'ALL', incomplete: 'true' },
        ...{ birthdays: 'true', origin: 'GOOGLE', tagId: 'vip' },
        ...{ sort: 'age', direction: 'asc', page: '1' },
      }),
    );
    // O que foi buscado não aparece no endereço.
    await waitFor(() =>
      expect(router.state.location.state).toMatchObject({
        filters: { search: 'paula' },
      }),
    );
    expect(router.state.location.search).toBe('');
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    await waitFor(() =>
      expect(lastQuery()).toMatchObject({ situation: 'ACTIVE', sort: 'age' }),
    );
    expect(lastQuery()).not.toHaveProperty('search');
  });

  it('sem ninguém com a busca, oferece cadastrar', async () => {
    list = patientsList({ patients: [] });
    const { user, router } = open();
    expect(await screen.findByText('Nenhum paciente ativo')).toBeVisible();
    await user.type(
      screen.getByLabelText('Buscar na lista de pacientes'),
      'zz',
    );
    expect(await screen.findByText('Nenhum paciente encontrado')).toBeVisible();
    await waitFor(() =>
      expect(router.state.location.state).toMatchObject({ fromList: true }),
    );
    // A tela recebe o endereço novo um instante depois do roteador.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    await user.click(
      screen.getByRole('button', { name: 'Cadastrar novo paciente' }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'Novo paciente' }),
    ).toBeVisible();
  });

  it('troca de página', async () => {
    list = patientsList({ total: 120, page: 1 });
    const { user } = open();
    await table();
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    expect(
      screen.getByText('Mostrando 1 a 3 de 120 pacientes ativos'),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Próxima' }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ page: '2' }));
  });

  it('tira do filtro a etiqueta que foi apagada', async () => {
    const filters = { tag: 'apagada' };
    renderApp({ pathname: ROOT, state: { filters } }, { as: 'ana' });
    await table();
    await waitFor(() => expect(lastQuery()).not.toHaveProperty('tagId'));
  });

  it('a falha ao abrir deixa tentar de novo', async () => {
    server.use(
      http.get(
        apiUrl('/patients'),
        () => apiErrorResponse(403, 'FORBIDDEN', 'Sem acesso.'),
        { once: true },
      ),
    );
    const { user } = open();
    await user.click(
      await screen.findByRole('button', { name: 'Tentar de novo' }),
    );
    expect(await table()).toBeVisible();
  });

  it('no celular, são cartões, sem os traços e sem trocar o modo', async () => {
    setViewportWidth(390);
    open({ session: withPreview });
    const cards = await screen.findByRole('list', {
      name: 'Pacientes da clínica',
    });
    expect(within(cards).queryByText('—')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Modo de visão' })).toBeNull();
  });
});

describe('prévia', () => {
  it('guarda o modo na conta e mostra quem foi escolhido', async () => {
    const { calls, answer } = recordCalls();
    answer(
      'patch',
      '/account/preferences',
      () => new Response(null, { status: 204 }),
    );
    const { user } = open();
    await table();
    await user.click(screen.getByRole('button', { name: 'Lista e prévia' }));
    const preview = within(
      await screen.findByRole('complementary', { name: 'Prévia do paciente' }),
    );
    expect(preview.getByText('Alergia a lidocaína')).toBeVisible();
    expect(preview.getByText(/paciente desde mar\/2024/)).toBeVisible();
    expect(preview.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute(
      ...['href', 'https://wa.me/5511993204410'],
    );
    await waitFor(() =>
      expect(calls).toEqual([
        { path: '/account/preferences', body: { patientsView: 'PREVIEW' } },
      ]),
    );

    await user.click(screen.getByRole('button', { name: /^Manuela Dias/ }));
    const minor = within(screen.getByRole('complementary'));
    expect(minor.getByText(/Responsável: Renata Dias \(mãe\)/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: /^Mariana Alves/ }));
    const quick = within(screen.getByRole('complementary'));
    expect(quick.getByText(/Falta: CPF e data de nascimento/)).toBeVisible();
    expect(quick.getByText(/Mariana Alves têm o mesmo celular/)).toBeVisible();
    expect(quick.getByText('não informada')).toBeVisible();
    expect(quick.getByText('nenhuma')).toBeVisible();
  });
});

describe('desativar e reativar', () => {
  it('desativa depois de confirmar, e a falha fica na janela', async () => {
    const { calls, answer } = recordCalls();
    answer('post', '/patients/juliana/deactivate', () =>
      calls.length === 1
        ? apiErrorResponse(409, 'CONFLICT', 'Não deu.')
        : patientView({ isActive: false }),
    );
    const { user } = open();
    await table();
    await user.click(
      screen.getByRole('button', { name: /^Desativar.*Juliana Prado/ }),
    );
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Desativar Juliana Prado?' }),
    );
    await user.click(dialog.getByRole('button', { name: 'Desativar' }));
    expect(await dialog.findByText('Não deu.')).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Desativar' }));
    expect(await toast('Juliana Prado: cadastro desativado.')).toBeVisible();
  });

  it('reativa direto', async () => {
    list = patientsList({ patients: [patientRow({ isActive: false })] });
    const { calls, answer } = recordCalls();
    answer('post', '/patients/juliana/reactivate', () => patientView());
    const { user } = open();
    await table();
    await user.click(
      screen.getByRole('button', { name: /^Reativar.*Juliana Prado/ }),
    );
    expect(await toast('Juliana Prado: cadastro reativado.')).toBeVisible();
    expect(calls).toHaveLength(1);
  });

  it('em somente leitura, os botões explicam o motivo', async () => {
    open({ session: sessionIn('READ_ONLY') });
    await table();
    expect(
      screen.getByRole('button', { name: /^Desativar.*Juliana Prado/ }),
    ).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('cadastros incompletos', () => {
  const PATH = `${ROOT}/incompletos`;

  it('lista o que falta e completa', async () => {
    list = patientsList({ patients: [quickRow()] });
    server.use(
      http.get(apiUrl('/patients/:id'), () =>
        HttpResponse.json(patientView({}, quickRow())),
      ),
    );
    const { calls, answer } = recordCalls();
    answer('patch', '/patients/mariana-2', () =>
      patientView({ name: 'Mariana Alves Souza', missing: [] }),
    );
    const { user } = open({ as: 'fernanda' }, PATH);
    expect(await screen.findByText('Data de nascimento')).toBeVisible();
    expect(screen.getByText(/Mesmo celular de Mariana Alves\./)).toBeVisible();
    expect(lastQuery()).toMatchObject({ incomplete: 'true' });

    await user.click(screen.getByRole('button', { name: /^Completar/ }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Editar cadastro' }),
    );
    expect(await dialog.findByText('Faltam 2')).toBeVisible();
    expect(dialog.getAllByText('Falta preencher')).toHaveLength(2);
    await user.type(dialog.getByLabelText('CPF'), '52998224725');
    await user.type(dialog.getByLabelText('Data de nascimento'), '10031992');
    expect(dialog.queryByText('Falta preencher')).toBeNull();
    await user.click(dialog.getByRole('button', { name: 'Salvar alterações' }));
    expect(
      await toast('Cadastro completo. Mariana Alves Souza saiu desta lista.'),
    ).toBeVisible();
    expect(calls).toEqual([
      {
        path: '/patients/mariana-2',
        body: { cpf: '52998224725', birthDate: '1992-03-10' },
      },
    ]);
  });

  it('sem nenhum, leva de volta à lista', async () => {
    list = patientsList({ patients: [] });
    open({ as: 'ana' }, PATH);
    expect(await screen.findByText('Nenhum cadastro incompleto')).toBeVisible();
  });

  it('não existe para quem só consulta', async () => {
    open({ as: 'carla' }, PATH);
    expect(await screen.findByText('Página não encontrada')).toBeVisible();
    expect(queries).toHaveLength(0);
  });
});

describe('acesso de suporte', () => {
  it('não mostra a saúde', async () => {
    list = patientsList({ patients: [patientRow({ health: null })] });
    server.use(
      http.get(apiUrl('/patients/:id'), () =>
        HttpResponse.json(patientView({ health: null })),
      ),
    );
    const { user } = open({
      session: viewedSession('ana', { unlockedSecondsLeft: 300 }),
    });
    await table();
    expect(screen.queryByText(/Alergia/)).toBeNull();
    await user.click(
      screen.getByRole('button', { name: /^Editar.*Juliana Prado/ }),
    );
    await user.click(await screen.findByRole('tab', { name: 'Saúde' }));
    expect(
      screen.getByText('Conteúdo clínico oculto no acesso de suporte.'),
    ).toBeVisible();
  });
});
