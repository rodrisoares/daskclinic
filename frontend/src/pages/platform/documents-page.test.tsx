import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { DocumentView } from '@/lib/platform/documents-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import {
  acceptanceClinics,
  dayIn,
  documentText,
  documentViews,
} from '@/test/platform';
import { recordCalls } from '@/test/record-calls';
import { renderApp } from '@/test/render-app';
import { setTableWidth } from '@/test/table-size';
import { setViewportWidth } from '@/test/viewport';

const PATH = '/plataforma/documentos';
let documents: DocumentView[];
let api: ReturnType<typeof recordCalls>;

beforeEach(() => {
  setViewportWidth(1440);
  setTableWidth();
  documents = documentViews();
  api = recordCalls();
  server.use(
    http.get(apiUrl('/platform/documents'), () => HttpResponse.json(documents)),
    http.get(apiUrl('/platform/documents/:kind/acceptances'), () =>
      HttpResponse.json({ clinics: acceptanceClinics() }),
    ),
    http.get(apiUrl('/platform/documents/versions/:id'), ({ params }) =>
      HttpResponse.json(
        params.id === 'contrato-2'
          ? documentText({
              ...documents[2].versions[0],
              kind: 'DATA_PROCESSING_AGREEMENT',
            })
          : documentText({ id: String(params.id) }),
      ),
    ),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

type User = ReturnType<typeof renderApp>['user'];
const press = async (user: User, name: string | RegExp) =>
  user.click(await screen.findByRole('button', { name }));
const pick = (user: User, name: RegExp) =>
  screen
    .findByRole('group', { name: 'Documento' })
    .then((group) => user.click(within(group).getByRole('button', { name })));
const dialog = (name: string | RegExp) => screen.findByRole('dialog', { name });

describe('os documentos', () => {
  it('mostra cada documento com quem aceita', async () => {
    const { user } = renderApp(PATH, { as: 'bruno' });
    expect(await screen.findByText('Clínicas com todos')).toBeVisible();
    await pick(user, /^Contrato/);
    expect(await screen.findByText('Quem fica travado')).toBeVisible();
    expect(screen.getAllByText(/Ninguém falta\./)[0]).toBeVisible();
    await pick(user, /do link/);
    expect(
      await screen.findByText(/^Cada paciente aceita a política/),
    ).toBeVisible();
  });

  it('abre o texto com o que é novo', async () => {
    const { user } = renderApp(PATH, { as: 'bruno' });
    await press(user, /^Ver o texto ?da v2/);
    const window = within(await dialog('Termos de uso · v2'));
    expect(
      await window.findByRole('heading', { name: 'Vale-presente' }),
    ).toBeVisible();
    expect(window.getAllByText('Novo nesta versão')).toHaveLength(1);
  });
});

describe('os aceites', () => {
  it('filtra as clínicas e mostra as pessoas de uma', async () => {
    const { user } = renderApp(PATH, { as: 'bruno' });
    await press(user, /^Falta alguém/);
    expect(await screen.findByText('Mostrando 1 de 1 clínica.')).toBeVisible();
    await press(user, /^Ver quem falta ?em Clínica Modelo/);
    const window = within(await dialog(/^Clínica Modelo · Termos de uso v2/));
    expect(window.getByText('Paulo Reis')).toBeVisible();
    expect(window.getByText('Falta')).toBeVisible();
  });

  it('mostra por pessoa, em tabela', async () => {
    const { user } = renderApp(PATH, { as: 'bruno' });
    await user.click(await screen.findByRole('button', { name: 'Por pessoa' }));
    await user.click(screen.getByRole('button', { name: 'Tabela' }));
    const table = await screen.findByRole('table', {
      name: 'Aceites por pessoa',
    });
    expect(
      within(table).getByText('Clínica Jardins e Clínica Modelo'),
    ).toBeVisible();
    await press(user, /^Faltam/);
    expect(screen.getByText('Mostrando 2 de 2 pessoas.')).toBeVisible();
  });

  it('a falha dos aceites não tira o resto da tela', async () => {
    server.use(
      http.get(apiUrl('/platform/documents/:kind/acceptances'), () =>
        apiErrorResponse(500, 'INTERNAL_ERROR', 'Algo deu errado.'),
      ),
    );
    renderApp(PATH, { as: 'bruno' });
    expect(
      await screen.findByRole(
        'button',
        { name: 'Tentar de novo' },
        { timeout: 5000 },
      ),
    ).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Versões' })).toBeVisible();
  });
});

describe('publicar e editar', () => {
  it('recusa o documento que já tem uma agendada', async () => {
    const { user } = renderApp(PATH, { as: 'bruno' });
    await press(user, 'Publicar versão nova');
    const window = within(await dialog('Publicar versão nova'));
    await user.click(window.getByRole('radio', { name: /^Contrato/ }));
    await user.click(window.getByRole('button', { name: 'Continuar' }));
    expect(
      await window.findByText(/^O Contrato já tem a v2 agendada/),
    ).toBeVisible();
  });

  it('publica a partir do texto em vigor', async () => {
    api.answer(
      'post',
      '/platform/documents/TERMS_OF_USE/versions',
      () => documents,
    );
    const { user } = renderApp(PATH, { as: 'bruno' });
    await press(user, 'Publicar versão nova');
    const window = within(await dialog('Publicar versão nova'));
    const go = () =>
      user.click(window.getByRole('button', { name: 'Continuar' }));
    await go();
    const body = await window.findByLabelText('Texto da versão nova');
    expect((body as HTMLTextAreaElement).value).toContain('## Vale-presente');
    await go();
    expect(await window.findByText(/^Escreva o resumo/)).toBeVisible();
    await user.type(window.getByLabelText('Resumo do que mudou'), 'Resumo');
    await user.type(window.getByLabelText('Título do item 1'), 'Prazo');
    await user.type(window.getByLabelText('Texto do item 1'), 'Um ano.');
    await user.click(window.getByRole('button', { name: 'Ver como fica' }));
    expect(
      window.getByRole('heading', { name: 'Vale-presente' }),
    ).toBeVisible();
    await go();
    const day = await window.findByLabelText('Começa a valer em');
    fireEvent.change(day, { target: { value: dayIn(0) } });
    const save = window.getByRole('button', { name: 'Agendar a versão' });
    await user.click(save);
    expect(
      await window.findByText(/^Escolha uma data a partir de amanhã/),
    ).toBeVisible();
    fireEvent.change(day, { target: { value: dayIn(5) } });
    await user.click(save);
    expect(
      await screen.findByText(/^Termos de uso v3 agendada/, { selector: 'p' }),
    ).toBeInTheDocument();
    expect(api.calls[0].body).toEqual({
      changeSummary: 'Resumo',
      changeItems: [{ title: 'Prazo', text: 'Um ano.' }],
      body: documentText().body,
      isProvisional: true,
      effectiveOn: dayIn(5),
    });
  });

  it('na política do link, o resumo fica no histórico', async () => {
    const { user } = renderApp(PATH, { as: 'bruno' });
    await pick(user, /do link/);
    await press(user, 'Publicar versão nova');
    const window = within(await dialog('Publicar versão nova'));
    await user.click(window.getByRole('button', { name: 'Continuar' }));
    expect(
      await window.findByText('Fica no histórico das versões.'),
    ).toBeVisible();
    await user.click(window.getByRole('button', { name: 'Continuar' }));
    expect(
      await window.findByText(/Ele fica no histórico das versões\./),
    ).toBeVisible();
  });

  it('edita a agendada', async () => {
    api.answer(
      'patch',
      '/platform/documents/versions/contrato-2',
      () => documents,
    );
    const { user } = renderApp(PATH, { as: 'bruno' });
    await pick(user, /^Contrato/);
    await press(user, /^Editar ?a v2/);
    const window = within(await dialog('Editar a versão agendada'));
    await user.click(
      window.getByRole('button', { name: 'Acrescentar um item' }),
    );
    await user.click(window.getByRole('button', { name: 'Tirar o item 2' }));
    await user.click(window.getByRole('button', { name: 'Continuar' }));
    expect(await window.findByLabelText('Começa a valer em')).toHaveValue(
      dayIn(12),
    );
    await user.click(window.getByRole('button', { name: 'Salvar a versão' }));
    await waitFor(() =>
      expect(api.calls[0]?.body).toMatchObject({ effectiveOn: dayIn(12) }),
    );
  });

  it('guarda o que foi escrito ao trocar de documento', async () => {
    const { user } = renderApp(PATH, { as: 'bruno' });
    await press(user, 'Publicar versão nova');
    const window = within(await dialog('Publicar versão nova'));
    const click = (name: string) =>
      user.click(window.getByRole('button', { name }));
    await click('Continuar');
    await user.type(
      await window.findByLabelText('Resumo do que mudou'),
      'Meu resumo',
    );
    await click('Voltar');
    await user.click(
      window.getByRole('radio', { name: /^Política de priv.*clínicas/ }),
    );
    await click('Continuar');
    expect(await window.findByLabelText('Resumo do que mudou')).toHaveValue('');
    await click('Voltar');
    await user.click(window.getByRole('radio', { name: /^Termos/ }));
    await click('Continuar');
    expect(await window.findByLabelText('Resumo do que mudou')).toHaveValue(
      'Meu resumo',
    );
  });
});
