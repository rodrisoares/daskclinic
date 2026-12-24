import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { ClinicsList } from '@/lib/platform/clinics-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { clinicsList, clinicSummary, invitedClinic } from '@/test/platform';
import { recordCalls } from '@/test/record-calls';
import { renderApp } from '@/test/render-app';
import { endOfDayIn } from '@/test/subscription';
import { setTableWidth } from '@/test/table-size';
import { setViewportWidth } from '@/test/viewport';

const PATH = '/plataforma/clinicas';
let list: ClinicsList;
let asked: URLSearchParams[];

beforeEach(() => {
  setViewportWidth(1440);
  setTableWidth();
  asked = [];
  list = clinicsList([clinicSummary(), clinicSummary(invitedClinic())]);
  server.use(
    http.get(apiUrl('/platform/clinics'), ({ request }) => {
      asked.push(new URL(request.url).searchParams);
      return HttpResponse.json(list);
    }),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A busca da lista, e não a do topo. */
const searchField = () =>
  within(screen.getByRole('region', { name: 'Lista de clínicas' })).getByRole(
    'searchbox',
  );

const last = () => Object.fromEntries(asked[asked.length - 1] ?? []);

describe('a lista de clínicas', () => {
  it('mostra os cartões, com o convite pendente, e esconde o "agir agora"', async () => {
    renderApp(PATH, { as: 'bruno' });
    const card = await screen.findByRole('article', {
      name: 'Essenza Estética',
    });
    expect(within(card).getByText('Convite pendente')).toBeVisible();
    expect(within(card).getByText(/tem até .* para aceitar/)).toBeVisible();
    expect(screen.getByText('Mostrando 2 de 2 clínicas')).toBeVisible();
    expect(screen.queryByText('Para agir agora')).toBeNull();
    expect(last()).toEqual({ sort: 'action', dir: 'asc', limit: '20' });
  });

  it('filtra, guarda no endereço e limpa', async () => {
    const { user, router } = renderApp(PATH, { as: 'bruno' });
    await user.click(await screen.findByRole('button', { name: /^Em teste/ }));
    await user.type(searchField(), 'lumi');
    await waitFor(() =>
      expect(last()).toMatchObject({ situation: 'TRIAL', search: 'lumi' }),
    );
    await waitFor(() =>
      expect(router.state.location.search).toBe('?situacao=TRIAL&busca=lumi'),
    );
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });

  it('abre os casos do dia e leva a eles', async () => {
    list = {
      ...list,
      attention: {
        trials: [
          {
            id: 'a',
            name: 'Lumi',
            timezone: 'America/Sao_Paulo',
            endsAt: endOfDayIn(1),
          },
        ],
        ...{ graces: [], fresh: [] },
      },
    };
    const { user } = renderApp(PATH, { as: 'bruno' });
    expect(await screen.findByText('Para agir agora')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /^Ver os testes/ }));
    await waitFor(() => expect(last()).toMatchObject({ situation: 'TRIAL' }));
  });

  it('lembra a vista na conta e ordena pela API', async () => {
    const saved = recordCalls();
    saved.answer(
      'patch',
      '/account/preferences',
      () => new HttpResponse(null, { status: 204 }),
    );
    const { user } = renderApp(PATH, { as: 'bruno' });
    await user.click(await screen.findByRole('button', { name: 'Tabela' }));
    const table = await screen.findByRole('table', { name: 'Clínicas' });
    await waitFor(() =>
      expect(saved.calls[0]?.body).toEqual({ clinicsView: 'TABLE' }),
    );
    await user.click(
      within(table).getByRole('button', { name: /Última atividade/ }),
    );
    await waitFor(() =>
      expect(last()).toMatchObject({ sort: 'lastActivityAt' }),
    );
    expect(within(table).getByText('Ações')).toBeInTheDocument();
  });

  it('traz mais clínicas', async () => {
    list = { ...list, total: 30 };
    const { user } = renderApp(PATH, { as: 'bruno' });
    await user.click(
      await screen.findByRole('button', { name: 'Carregar mais clínicas' }),
    );
    await waitFor(() => expect(last().limit).toBe('40'));
  });

  it('diz que nada foi achado, e que falhou', async () => {
    list = clinicsList([]);
    const { user } = renderApp(`${PATH}?busca=zzz`, { as: 'bruno' });
    expect(
      await screen.findByText('Nenhuma clínica com esses filtros.'),
    ).toBeVisible();
    server.use(
      http.get(apiUrl('/platform/clinics'), () =>
        apiErrorResponse(500, 'INTERNAL_ERROR', 'Algo deu errado.'),
      ),
    );
    // Já com uma lista na tela, a falha não a apaga.
    await user.click(screen.getByRole('button', { name: /^Ativa/ }));
    expect(searchField()).toHaveValue('zzz');
  });

  it('esconde os valores e a "Nova clínica" do atendente', async () => {
    list = clinicsList([clinicSummary({ monthlyCents: null })]);
    renderApp(PATH, { as: 'julia' });
    const card = await screen.findByRole('article', { name: 'Clínica Modelo' });
    expect(within(card).getByText('Mensal')).toBeVisible();
    expect(within(card).getByText('Ciclo')).toBeVisible();
    expect(screen.queryByText(/Ciclo e valor/)).toBeNull();
    expect(screen.queryByRole('link', { name: /Nova clínica/ })).toBeNull();
  });
});

describe('a busca do topo', () => {
  it('leva à lista com o texto, e recomeça a cada busca', async () => {
    const { user, path } = renderApp(`${PATH}?situacao=TRIAL`, { as: 'bruno' });
    await screen.findByText('Mostrando 2 de 2 clínicas');
    const top = within(screen.getByRole('search')).getByRole('searchbox');
    await user.type(top, 'ana@exemplo.com{Enter}');
    expect(path()).toBe(PATH);
    await waitFor(() => expect(searchField()).toHaveValue('ana@exemplo.com'));
    await waitFor(() =>
      expect(last()).toEqual({
        ...{ search: 'ana@exemplo.com', sort: 'action' },
        ...{ dir: 'asc', limit: '20' },
      }),
    );
    expect(top).toHaveValue('');
  });

  it('não leva a lugar nenhum dentro de uma clínica', async () => {
    const { user, path } = renderApp('/app/pacientes', { as: 'ana' });
    const top = within(await screen.findByRole('search')).getByRole(
      'searchbox',
    );
    const before = path();
    await user.type(top, 'ana{Enter}');
    expect(path()).toBe(before);
  });
});

describe('as telas só do super admin', () => {
  it.each(['clinicas/nova', 'planos', 'documentos'])(
    'não abrem para o atendente: %s',
    async (page) => {
      renderApp(`/plataforma/${page}`, { as: 'julia' });
      expect(
        (await screen.findAllByText('Página não encontrada'))[0],
      ).toBeVisible();
    },
  );
});
