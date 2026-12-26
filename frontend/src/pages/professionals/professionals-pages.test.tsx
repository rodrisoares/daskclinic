import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { ProfessionalsView } from '@/lib/professionals/professionals-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { ana, professional, professionalsView } from '@/test/professionals';
import { recordCalls } from '@/test/record-calls';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';
import { stubResizeObserver } from '@/test/support';
import { teamInvite, teamView } from '@/test/team';

const ROOT = '/app/configuracoes/profissionais';
const REVIEW = 'Ver o que muda e salvar';
let view: ProfessionalsView;

beforeEach(() => {
  stubResizeObserver();
  view = professionalsView();
  server.use(
    http.get(apiUrl('/professionals'), () => HttpResponse.json(view)),
    http.get(apiUrl('/team'), () =>
      HttpResponse.json(
        teamView({
          invites: [
            teamInvite({
              id: 'nina',
              name: 'Nina Prado',
              role: 'PROFESSIONAL',
            }),
          ],
        }),
      ),
    ),
    http.get(
      apiUrl('/my-professional'),
      () => new HttpResponse(null, { status: 500 }),
    ),
  );
});

afterEach(() => vi.unstubAllGlobals());

const button = (name: string | RegExp) => screen.findByRole('button', { name });
const toast = (text: string | RegExp) =>
  screen.findByText(text, { selector: 'p' });

describe('lista', () => {
  it('mostra quem tem agenda, com os serviços e o alerta do registro', async () => {
    renderApp(ROOT, { as: 'ana' });
    const carla = within(
      await screen.findByRole('article', { name: 'Dra. Carla Souza' }),
    );
    expect(carla.getByText('2 serviços')).toBeVisible();
    expect(
      carla.getByText('Limpeza de pele e Preenchimento labial'),
    ).toBeVisible();
    expect(carla.getByText(/^Seg a sex, 08:00.–.17:00, almoço/)).toBeVisible();
    expect(carla.getByText(/^Sem registro no conselho/)).toBeVisible();
    expect(
      carla.getByRole('link', { name: 'Abrir o perfil de Dra. Carla' }),
    ).toHaveAttribute('href', `${ROOT}/pro-carla`);
    const me = within(screen.getByRole('article', { name: 'Dra. Ana Lima' }));
    expect(me.queryByText(/^Sem registro/)).toBeNull();
    expect(screen.getByText(/convite de profissional enviado/)).toBeVisible();
    expect(screen.getByText('4 de 5')).toBeVisible();
  });

  it('sem ninguém, diz isso', async () => {
    view = professionalsView({ professionals: [] });
    renderApp(ROOT, { as: 'ana' });
    expect(await screen.findByText('Ninguém tem agenda ainda.')).toBeVisible();
  });

  it.each(['fernanda', 'carla'] as const)('%s não abre', async (as) => {
    renderApp(ROOT, { as });
    await screen.findByRole('main');
    expect(screen.queryByText('Configurações')).toBeNull();
  });
});

describe('uma pessoa', () => {
  const open = (options: Parameters<typeof renderApp>[1] = { as: 'ana' }) =>
    renderApp(`${ROOT}/pro-carla`, options);

  it('manda só o que mudou e avisa sem impedir', async () => {
    const { calls, answer } = recordCalls();
    answer('patch', '/professionals/pro-carla', () => {
      view = professionalsView({
        professionals: [
          ana(),
          professional({ council: 'CRBM 1', serviceIds: [], color: '#D6457A' }),
        ],
      });
      return view;
    });
    const { user } = open();
    await user.type(
      await screen.findByLabelText('Registro no conselho'),
      'CRBM 1',
    );
    expect(
      screen.getByLabelText(/R\$\s1\.200,00 com Dra\. Carla/),
    ).toBeChecked();
    await user.click(screen.getByLabelText(/^Limpeza de pele/));
    await user.click(screen.getByLabelText(/^Preenchimento labial/));
    expect(screen.getByText(/^Nenhum serviço marcado/)).toBeVisible();
    await user.click(await button(/^Rosa/));
    expect(screen.getByText(/Essa cor já é de Dra\. Ana\./)).toBeVisible();
    await user.click(await button(REVIEW));
    await user.click(await button('Salvar'));
    await toast(
      'Perfil de Dra. Carla Souza salvo. A mudança fica na auditoria.',
    );
    expect(calls).toEqual([
      {
        path: '/professionals/pro-carla',
        body: {
          council: 'CRBM 1',
          color: '#D6457A',
          removeServiceIds: ['limpeza', 'preenchimento'],
        },
      },
    ]);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: REVIEW })).toBeNull(),
    );
  });

  it('com o nome vazio, diz o que corrigir', async () => {
    const { user } = open();
    await user.clear(await screen.findByLabelText('Nome de exibição'));
    expect(screen.getByText('Escreva o nome de exibição.')).toBeVisible();
    expect(screen.getByText(/Nome de exibição: escreva/)).toBeVisible();
  });

  it('um endereço sem ninguém mostra a página não encontrada', async () => {
    renderApp(`${ROOT}/nada`, { as: 'ana' });
    expect(
      await screen.findByRole('heading', { name: 'Página não encontrada' }),
    ).toBeVisible();
  });

  it('a falha ao salvar não perde o que foi digitado', async () => {
    server.use(
      http.patch(apiUrl('/professionals/pro-carla'), () =>
        apiErrorResponse(500, 'INTERNAL_ERROR', 'Deu errado.'),
      ),
    );
    const { user } = open();
    await user.type(await screen.findByLabelText('Especialidade'), ' X');
    await user.click(await button(REVIEW));
    await user.click(await button('Salvar'));
    expect(await screen.findByText(/Deu errado|Algo deu errado/)).toBeVisible();
    expect(screen.getByLabelText('Especialidade')).toHaveValue(
      'Biomédica esteta X',
    );
  });

  it('em somente leitura, nada muda', async () => {
    const [first] = SESSIONS.ana.clinics;
    open({
      session: {
        ...SESSIONS.ana,
        clinics: [{ ...first, situation: 'READ_ONLY' }],
      },
    });
    expect(await screen.findByLabelText('Nome de exibição')).toBeDisabled();
    expect(screen.getByLabelText(/^Limpeza de pele/)).toBeDisabled();
  });
});
