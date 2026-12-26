import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { MyProfessionalView } from '@/lib/professionals/professionals-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import {
  ana,
  myProfessional,
  ownVersion,
  professional,
} from '@/test/professionals';
import { recordCalls } from '@/test/record-calls';
import { renderApp } from '@/test/render-app';

const ROOT = '/app/meu-perfil';
let view: MyProfessionalView;

beforeEach(() => {
  view = myProfessional();
  server.use(
    http.get(apiUrl('/my-professional'), () => HttpResponse.json(view)),
  );
});

const button = (name: string | RegExp) => screen.findByRole('button', { name });
const toast = (text: string | RegExp) =>
  screen.findByText(text, { selector: 'p' });

describe('perfil profissional', () => {
  const open = () => renderApp(`${ROOT}/perfil-profissional`, { as: 'carla' });

  it('manda só o que mudou, e mostra o que é dos donos', async () => {
    const { calls, answer } = recordCalls();
    answer('patch', '/my-professional', () => {
      view = myProfessional({
        professional: professional({ council: 'CRBM 1' }),
      });
      return view;
    });
    const { user } = open();
    const council = await screen.findByLabelText(/^Registro no conselho/);
    expect(screen.getByText('Para mudar, fale com Ana Lima.')).toBeVisible();
    await user.type(council, ' CRBM 1');
    await user.click(await button('Salvar o perfil'));
    await toast('Perfil profissional salvo.');
    expect(calls[0].body).toEqual({ council: 'CRBM 1' });
    expect(council).toHaveValue('CRBM 1');
  });

  it('não salva sem o nome, e a falha aparece no formulário', async () => {
    server.use(
      http.patch(apiUrl('/my-professional'), () =>
        apiErrorResponse(400, 'X', 'Recusado.'),
      ),
    );
    const { user } = open();
    const name = await screen.findByLabelText('Nome de exibição');
    await user.clear(name);
    await user.click(await button('Salvar o perfil'));
    expect(screen.getByText('Escreva o nome de exibição.')).toBeVisible();
    await user.type(name, 'Carla');
    await user.click(await button('Salvar o perfil'));
    expect(await screen.findByText('Recusado.')).toBeVisible();
    expect(name).toHaveValue('Carla');
  });

  it('pergunta antes de sair com algo mudado', async () => {
    const { user } = open();
    await user.type(await screen.findByLabelText('Especialidade'), 'x');
    await user.click(screen.getByRole('link', { name: 'Tema' }));
    expect(await screen.findByRole('alertdialog')).toBeVisible();
  });
});

describe('grade', () => {
  const open = () => renderApp(`${ROOT}/grade`, { as: 'carla' });

  it('manda só o dia mudado', async () => {
    const { calls, answer } = recordCalls();
    answer('patch', '/my-professional', () => view);
    const { user } = open();
    await user.click(await screen.findByLabelText('Sábado: atende'));
    expect(screen.getByText('5 h por dia')).toBeVisible();
    await user.click(await button('Salvar a grade'));
    expect(await screen.findByText('Grade salva.')).toBeVisible();
    expect(calls[0].body).toEqual({
      week: [
        { weekday: 6, periods: [{ opensAt: '08:00', closesAt: '13:00' }] },
      ],
    });
  });

  it('acusa o horário errado no dia, e não envia', async () => {
    const { user } = open();
    fireEvent.change(await screen.findByLabelText('Segunda: fim'), {
      target: { value: '20:00' },
    });
    expect(
      screen.getByText('Fora do horário da clínica (08:00–19:00).'),
    ).toBeVisible();
    await user.click(await button('Salvar a grade'));
    expect(screen.getByText(/^Corrija segunda/i)).toBeVisible();
    expect(screen.getByLabelText('Domingo: atende')).toBeDisabled();
  });
});

describe('protocolos', () => {
  const open = () => renderApp(`${ROOT}/protocolos`, { as: 'carla' });

  it('mostra a pendência, compara e marca como conferida', async () => {
    const { calls, answer } = recordCalls();
    answer('post', '/my-professional/protocols/preenchimento/check', () => {
      const [first, ...others] = view.protocols;
      view = {
        ...view,
        protocols: [{ ...first, own: ownVersion() }, ...others],
      };
      return view;
    });
    const { user } = open();
    expect(
      await screen.findByRole('link', { name: /^Protocolos\s*Conferir/ }),
    ).toBeVisible();
    await user.click(await button(/^Comparar as versões/));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Preenchimento labial' }),
    );
    expect(dialog.getByText('Antes: Fotografar de frente.')).toBeVisible();
    await user.click(
      dialog.getByRole('button', { name: 'Marcar como conferida' }),
    );
    await toast(/^Versão conferida/);
    expect(calls.map(({ body }) => body)).toEqual([
      { seenAt: '2026-12-02T15:00:00.000Z' },
    ]);
    await waitFor(() => expect(screen.queryByText('Conferir')).toBeNull());
  });

  it('se a clínica mudou de novo, mostra a mudança e não confere', async () => {
    server.use(
      http.post(
        apiUrl('/my-professional/protocols/preenchimento/check'),
        () => {
          const [first, ...others] = view.protocols;
          const clinic = {
            ...first.clinic!,
            steps: [{ id: 'novo', text: 'Passo recém-escrito.' }],
            updatedAt: '2026-12-03T15:00:00.000Z',
          };
          view = { ...view, protocols: [{ ...first, clinic }, ...others] };
          return apiErrorResponse(409, 'CONFLICT', 'Mudou de novo.');
        },
      ),
    );
    const { user } = open();
    await user.click(await button(/^Comparar as versões/));
    await user.click(await button('Marcar como conferida'));
    expect(await screen.findByText('Mudou de novo.')).toBeVisible();
    expect(await screen.findByText('Passo recém-escrito.')).toBeVisible();
    expect(await button('Marcar como conferida')).toBeEnabled();
  });

  it('escreve a primeira versão a partir da cópia', async () => {
    const { calls, answer } = recordCalls();
    answer('put', '/my-professional/protocols/limpeza', () => view);
    const { user } = open();
    await user.click(await button('Escrever a minha versão, Limpeza de pele'));
    await user.click(await button('Continuar com a cópia'));
    const first = await screen.findByLabelText('Passo 1');
    await user.clear(first);
    await user.type(first, 'Meu passo.');
    await user.click(await button('Salvar a minha versão'));
    await toast(/^Sua versão de Limpeza de pele foi salva/);
    expect(calls[0].body).toEqual({
      seenAt: view.protocols.find(({ serviceId }) => serviceId === 'limpeza')
        ?.clinic?.updatedAt,
      steps: [
        { text: 'Meu passo.' },
        { text: 'Fotografar os lábios.' },
        { text: 'Aplicar o anestésico.' },
      ],
    });
  });

  it('salva a cópia sem mudar nada', async () => {
    const { calls, answer } = recordCalls();
    answer('put', '/my-professional/protocols/limpeza', () => view);
    const { user } = open();
    await user.click(await button('Escrever a minha versão, Limpeza de pele'));
    await user.click(await button('Continuar com a cópia'));
    await user.click(await button('Salvar a minha versão'));
    await toast(/foi salva/);
    expect(calls).toHaveLength(1);
  });

  it('fica aberta, com a recusa, se a pessoa deixou de realizar', async () => {
    server.use(
      http.put(apiUrl('/my-professional/protocols/limpeza'), () => {
        view = { ...view, protocols: [] };
        return apiErrorResponse(404, 'NOT_FOUND', 'Não foi encontrado.');
      }),
    );
    const { user } = open();
    await user.click(await button('Escrever a minha versão, Limpeza de pele'));
    await user.click(await button('Continuar com a cópia'));
    const [first] = await screen.findAllByRole('textbox');
    await user.type(first, ' com cuidado');
    await user.click(await button('Salvar a minha versão'));
    expect(await screen.findByText('Não foi encontrado.')).toBeVisible();
    expect(await screen.findByText(/ainda não realiza nenhum/)).toBeVisible();
    expect((first as HTMLTextAreaElement).value).toMatch(/com cuidado$/);
  });

  it('volta a usar o da clínica depois de confirmar', async () => {
    const { calls, answer } = recordCalls();
    answer('delete', '/my-professional/protocols/preenchimento', () => view);
    const { user } = open();
    await user.click(await button(/^Voltar a usar o da clínica/));
    await user.click(await button('Apagar a minha versão'));
    await toast(/foi apagada/);
    expect(calls).toHaveLength(1);
  });

  it('quem é dono tem o atalho para o protocolo da clínica', async () => {
    const { unmount } = open();
    await button(/^Comparar as versões/);
    expect(screen.queryByText(/^Abrir na tela do serviço/)).toBeNull();
    unmount();
    view = myProfessional({ professional: ana() });
    renderApp(`${ROOT}/protocolos`, { as: 'ana' });
    const links = await screen.findAllByRole('link', {
      name: /^Abrir na tela do serviço/,
    });
    expect(links[0]).toHaveAttribute(
      'href',
      '/app/configuracoes/servicos/preenchimento',
    );
  });

  it('sem nenhum procedimento, diz de quem depende', async () => {
    view = myProfessional({ protocols: [] });
    open();
    expect(await screen.findByText(/^Você ainda não realiza/)).toBeVisible();
  });

  it('com a API fora, deixa tentar de novo', async () => {
    server.use(
      http.get(apiUrl('/my-professional'), () =>
        apiErrorResponse(400, 'X', 'Fora.'),
      ),
    );
    open();
    expect(await screen.findByText('Fora.')).toBeVisible();
  });
});
