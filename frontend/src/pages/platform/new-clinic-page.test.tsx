import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { clinicDetail, invitedClinic, scheduledPrices } from '@/test/platform';
import { recordCalls } from '@/test/record-calls';
import { renderApp } from '@/test/render-app';
import { setViewportWidth } from '@/test/viewport';

const PATH = '/plataforma/clinicas/nova';
const LINK = 'https://daskclinic.test/convite#token=abc';
let api: ReturnType<typeof recordCalls>;
let reply: () => object;

beforeEach(() => {
  setViewportWidth(1440);
  api = recordCalls();
  reply = () => ({ clinic: clinicDetail(invitedClinic()), inviteLink: LINK });
  api.answer('post', '/platform/clinics', () => reply());
  server.use(
    http.get(apiUrl('/platform/prices'), () =>
      HttpResponse.json(scheduledPrices()),
    ),
  );
});

type User = ReturnType<typeof renderApp>['user'];
const next = async (user: User) =>
  user.click(await screen.findByRole('button', { name: 'Continuar' }));

/** Preenche até a revisão. */
async function fill(user: User) {
  await user.type(
    await screen.findByLabelText('Nome da clínica'),
    'Essenza Estética',
  );
  await next(user);
  await user.type(await screen.findByLabelText('Nome'), 'Simone Barros');
  await user.type(screen.getByLabelText('E-mail'), 'Simone@Exemplo.com');
  await next(user);
  await user.click(
    await screen.findByRole('button', { name: 'Uma vaga a mais' }),
  );
  await user.click(await screen.findByRole('radio', { name: /^Anual/ }));
  await next(user);
  await screen.findByRole('heading', { name: 'Revisar e enviar' });
}

describe('a Nova clínica', () => {
  it('confere cada etapa antes de seguir', async () => {
    const { user } = renderApp(PATH, { as: 'bruno' });
    await next(user);
    expect(await screen.findByText('Escreva o nome da clínica.')).toBeVisible();
    await user.type(screen.getByLabelText('Nome da clínica'), 'Essenza');
    await next(user);
    await user.type(await screen.findByLabelText('E-mail'), 'errado');
    await next(user);
    expect(
      await screen.findByText('Escreva o nome de quem vai ser titular.'),
    ).toBeVisible();
    expect(screen.getByText(/^Confira o e-mail\./)).toBeVisible();
    expect(api.calls).toEqual([]);
  });

  it('mostra a prévia, cria e deixa copiar o link', async () => {
    const { user } = renderApp(PATH, { as: 'bruno' });
    const copy = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValue(undefined);
    await fill(user);
    const preview = within(
      screen.getByRole('region', { name: 'Prévia do convite' }),
    );
    expect(
      preview.getByText('Sua clínica na DaskClinic: Essenza Estética'),
    ).toBeVisible();
    expect(preview.getByText('Olá, Simone.')).toBeVisible();
    expect(
      screen.getByText('2 vagas: 1 no valor base + 1 a mais'),
    ).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: 'Criar e enviar o convite' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Essenza Estética criada' }),
    ).toBeVisible();
    expect(api.calls[0].body).toEqual({
      ...{ name: 'Essenza Estética', type: 'FACIAL_AND_BODY' },
      ...{ holderName: 'Simone Barros', holderEmail: 'simone@exemplo.com' },
      ...{ seats: 2, cycle: 'ANNUAL' },
    });
    await user.click(
      screen.getByRole('button', { name: 'Copiar o link do convite' }),
    );
    await waitFor(() => expect(copy).toHaveBeenCalledWith(LINK));
    await user.click(
      screen.getByRole('button', { name: 'Criar outra clínica' }),
    );
    expect(await screen.findByLabelText('Nome da clínica')).toHaveValue('');
  });

  it('volta para a etapa do campo recusado, sem perder nada', async () => {
    reply = () =>
      apiErrorResponse(400, 'VALIDATION_ERROR', 'Confira os campos.', {
        fields: { holderEmail: ['Este e-mail não é aceito.'] },
      });
    const { user } = renderApp(PATH, { as: 'bruno' });
    await fill(user);
    await user.click(
      screen.getByRole('button', { name: 'Criar e enviar o convite' }),
    );
    expect(await screen.findByLabelText('E-mail')).toHaveValue(
      'Simone@Exemplo.com',
    );
    expect(screen.getByText('Este e-mail não é aceito.')).toBeVisible();
  });

  it('muda uma parte pela revisão e pergunta antes de sair', async () => {
    const { user, path } = renderApp(PATH, { as: 'bruno' });
    await fill(user);
    await user.click(screen.getByRole('button', { name: /^Mudar ?Clínica/ }));
    expect(await screen.findByLabelText('Nome da clínica')).toHaveValue(
      'Essenza Estética',
    );
    await user.click(screen.getByRole('link', { name: 'Cancelar' }));
    expect(await screen.findByRole('alertdialog')).toBeVisible();
    expect(path()).toBe(PATH);
  });

  it('segue sem os valores quando os preços falham', async () => {
    server.use(
      http.get(apiUrl('/platform/prices'), () =>
        apiErrorResponse(500, 'INTERNAL_ERROR', 'Algo deu errado.'),
      ),
    );
    const { user } = renderApp(PATH, { as: 'bruno' });
    await user.type(await screen.findByLabelText('Nome da clínica'), 'Lumi');
    await next(user);
    await user.type(await screen.findByLabelText('Nome'), 'Lu');
    await user.type(screen.getByLabelText('E-mail'), 'lu@exemplo.com');
    await next(user);
    expect(await screen.findByRole('radio', { name: 'Anual' })).toBeVisible();
  });
});
