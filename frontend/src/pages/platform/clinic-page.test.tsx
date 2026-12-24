import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { ClinicDetail } from '@/lib/platform/clinics-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import {
  clinicDetail,
  clinicsList,
  holderInvite,
  invitedClinic,
} from '@/test/platform';
import { recordCalls } from '@/test/record-calls';
import { renderApp } from '@/test/render-app';
import { endOfDayIn } from '@/test/subscription';
import { setTableWidth } from '@/test/table-size';
import { setViewportWidth } from '@/test/viewport';

const PATH = '/plataforma/clinicas/modelo';
const API = '/platform/clinics/modelo';
let clinic: ClinicDetail;
let api: ReturnType<typeof recordCalls>;

beforeEach(() => {
  setViewportWidth(1440);
  setTableWidth();
  clinic = clinicDetail();
  api = recordCalls();
  server.use(
    http.get(apiUrl(API), () => HttpResponse.json(clinic)),
    http.get(apiUrl('/platform/clinics'), () =>
      HttpResponse.json(clinicsList()),
    ),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

type User = ReturnType<typeof renderApp>['user'];
const open = (as: 'bruno' | 'julia' = 'bruno', query = '') =>
  renderApp(PATH + query, { as });
const press = async (user: User, name: string | RegExp) =>
  user.click(await screen.findByRole('button', { name }));
const dialog = (name: string | RegExp) => screen.findByRole('dialog', { name });
const toast = (text: string | RegExp) =>
  screen.findByText(text, { selector: 'p' });
const refusedPassword = () => apiErrorResponse(400, 'INVALID_PASSWORD', 'x');

describe('a página da clínica', () => {
  it('mostra o resumo e troca de aba pelo endereço', async () => {
    const { user, router } = open();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Clínica Modelo' }),
    ).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'Histórico' }));
    expect(await screen.findByText('Vagas: 3 → 4')).toBeVisible();
    expect(router.state.location.search).toBe('?aba=historico');
    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Resumo' })).toHaveFocus();
  });

  it('não acha a clínica que não existe', async () => {
    server.use(
      http.get(apiUrl(API), () =>
        apiErrorResponse(404, 'NOT_FOUND', 'Não encontramos.'),
      ),
    );
    open();
    expect(
      (await screen.findAllByText('Página não encontrada'))[0],
    ).toBeVisible();
  });

  it('dá ao atendente só o que é dele', async () => {
    open('julia', '?aba=equipe');
    expect((await screen.findAllByText('Carla Souza'))[0]).toBeVisible();
    expect(screen.queryByText('carla@exemplo.com')).toBeNull();
    expect(screen.queryByRole('tab', { name: /Assinatura/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Bloquear' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Trocar e-mail/ })).toBeNull();
  });
});

describe('as ações na clínica', () => {
  it('bloqueia em duas etapas, com a senha', async () => {
    let reply: () => object = refusedPassword;
    api.answer('post', `${API}/block`, () => reply());
    const { user } = open();
    await press(user, 'Bloquear');
    const window = within(await dialog('Bloquear a Clínica Modelo'));
    await user.click(window.getByRole('button', { name: 'Continuar' }));
    expect(
      await window.findByText('Escolha o motivo do bloqueio.'),
    ).toBeVisible();
    await user.click(window.getByRole('radio', { name: /Abuso/ }));
    await user.type(
      window.getByLabelText('Explique o que aconteceu'),
      'Envio em massa',
    );
    await user.click(window.getByRole('button', { name: 'Continuar' }));
    const password = await window.findByLabelText('Sua senha, para confirmar');
    await user.type(password, 'errada');
    await user.click(
      window.getByRole('button', { name: 'Bloquear a clínica' }),
    );
    expect(await window.findByText('Senha incorreta.')).toBeVisible();

    reply = () =>
      clinicDetail({
        situation: 'BLOCKED',
        blocked: {
          ...{ at: new Date().toISOString(), kind: 'ABUSE' },
          ...{ reason: 'Envio em massa', byName: 'Bruno Teixeira' },
        },
        can: { ...clinic.can, block: false, unblock: true },
      });
    await user.clear(password);
    await user.type(password, 'certa');
    await user.click(
      window.getByRole('button', { name: 'Bloquear a clínica' }),
    );
    expect(await screen.findByText(/^Clínica bloqueada hoje/)).toBeVisible();
    expect(api.calls[1].body).toEqual({
      ...{ kind: 'ABUSE', reason: 'Envio em massa', password: 'certa' },
    });
    expect(screen.getByRole('button', { name: 'Desbloquear' })).toBeEnabled();
  });

  it('desbloqueia, com a observação opcional', async () => {
    clinic = clinicDetail({
      situation: 'BLOCKED',
      blocked: {
        ...{ at: new Date().toISOString(), kind: 'FRAUD' },
        ...{ reason: 'x', byName: 'Bruno' },
      },
      can: { ...clinic.can, block: false, unblock: true },
    });
    api.answer('post', `${API}/unblock`, () => clinicDetail());
    const { user } = open();
    await press(user, 'Desbloquear');
    const window = within(await dialog(/^Desbloquear/));
    await user.click(window.getByRole('button', { name: 'Desbloquear' }));
    expect(await toast(/clínica desbloqueada/)).toBeInTheDocument();
    expect(api.calls[0].body).toEqual({});
  });

  it('estende o teste por dias ou até uma data', async () => {
    clinic = clinicDetail({
      ...{ situation: 'TRIAL', trialEndsAt: endOfDayIn(2) },
      can: { ...clinic.can, extendTrial: true },
    });
    api.answer('post', `${API}/extend-trial`, () => clinic);
    const { user } = open();
    await press(user, 'Estender o teste');
    const window = within(await dialog('Estender o teste'));
    await user.click(window.getByRole('radio', { name: /Até uma data/ }));
    await user.type(window.getByLabelText('Motivo'), 'Pediu mais tempo');
    await user.click(window.getByRole('button', { name: 'Estender o teste' }));
    expect(await window.findByText('Escolha a data.')).toBeVisible();
    await user.click(window.getByRole('radio', { name: /\+14 dias/ }));
    await user.click(window.getByRole('button', { name: /^Estender até/ }));
    await waitFor(() =>
      expect(api.calls[0]?.body).toEqual({
        ...{ days: 14, reason: 'Pediu mais tempo' },
      }),
    );
  });

  it('muda as vagas, sem passar das em uso', async () => {
    api.answer('post', `${API}/seats`, () => clinicDetail({ seats: 5 }));
    const { user } = open();
    await press(user, 'Mudar vagas');
    const window = within(await dialog('Mudar as vagas da Clínica Modelo'));
    expect(
      window.getByText(/Marina Castro \(convite pendente\)/),
    ).toBeVisible();
    await user.type(window.getByLabelText('Motivo'), 'Pedido');
    await user.click(window.getByRole('button', { name: 'Mudar vagas' }));
    expect(
      await window.findByText('Escolha uma quantidade diferente de 4.'),
    ).toBeVisible();
    await user.click(window.getByRole('button', { name: 'Uma vaga a mais' }));
    expect(window.getByText(/171,50/)).toBeVisible();
    await user.click(
      window.getByRole('button', { name: 'Mudar para 5 vagas' }),
    );
    await waitFor(() =>
      expect(api.calls[0]?.body).toEqual({
        ...{ seats: 5, currentSeats: 4, reason: 'Pedido' },
      }),
    );
  });
});

describe('as ações numa pessoa', () => {
  it('pede a troca do e-mail e diz se ele já é de alguém', async () => {
    let reply: () => object = () =>
      apiErrorResponse(409, 'ALREADY_EXISTS', 'Esse e-mail já tem conta.');
    api.answer('post', `${API}/members/carla/email`, () => reply());
    const { user } = open('bruno', '?aba=equipe');
    await press(user, /^Trocar e-mail de acesso ?de Carla/);
    const window = within(await dialog(/de Carla Souza$/));
    const email = window.getByLabelText('E-mail novo');
    await user.type(email, 'ana@exemplo.com');
    await user.selectOptions(
      window.getByLabelText('Como a identidade foi confirmada'),
      'PHONE_CALL',
    );
    await user.type(window.getByLabelText('Motivo'), 'Perdeu o acesso');
    await user.type(
      window.getByLabelText('Sua senha, para confirmar'),
      'senha',
    );
    const send = window.getByRole('button', { name: 'Trocar o e-mail' });
    await user.click(send);
    expect(
      await window.findByText('Esse e-mail já é de outra pessoa da clínica.'),
    ).toBeVisible();
    await user.clear(email);
    await user.type(email, 'Nova@Exemplo.com');
    await user.click(send);
    expect(await window.findByText('Esse e-mail já tem conta.')).toBeVisible();
    reply = () => clinic;
    await user.click(send);
    expect(
      await toast(/^Link de confirmação enviado para nova@exemplo.com/),
    ).toBeInTheDocument();
    expect(api.calls[1].body).toEqual({
      ...{ newEmail: 'nova@exemplo.com', identity: 'PHONE_CALL' },
      ...{ reason: 'Perdeu o acesso', password: 'senha' },
    });
  });

  it('desliga o 2FA só de quem o tem', async () => {
    api.answer('post', `${API}/members/ana/two-factor/disable`, () => clinic);
    const { user } = open('bruno', '?aba=equipe');
    await screen.findByText('carla@exemplo.com');
    expect(
      screen.queryByRole('button', { name: /^Desligar o 2FA ?de Carla/ }),
    ).toBeNull();
    await press(user, /^Desligar o 2FA ?de Ana/);
    const window = within(await dialog('Desligar o 2FA de Ana Lima'));
    await user.click(window.getByRole('button', { name: 'Desligar o 2FA' }));
    expect(
      await window.findByText('Escolha como a identidade foi confirmada.'),
    ).toBeVisible();
    expect(api.calls).toEqual([]);
  });
});

describe('a clínica que espera o aceite', () => {
  beforeEach(() => {
    clinic = clinicDetail({
      ...{ ...invitedClinic(), id: 'modelo' },
      ...{ members: [], legal: [], seatHolders: [] },
    });
  });

  it('reenvia o convite e espera para reenviar de novo', async () => {
    api.answer('post', `${API}/holder-invite/resend`, () => ({
      clinic: {
        ...clinic,
        holderInvite: holderInvite({ resendInSeconds: 60 }),
      },
      inviteLink: 'https://x/convite#token=a',
    }));
    const { user } = open();
    await press(user, 'Reenviar o convite');
    expect(await toast(/^Convite reenviado para simone/)).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: /^Reenviar em/ }),
    ).toBeDisabled();
    expect(
      screen.getByText('O teste começa quando o convite for aceito.'),
    ).toBeVisible();
  });

  it('corrige o nome e o e-mail, com a senha', async () => {
    api.answer('patch', `${API}/holder-invite`, () => ({
      clinic,
      inviteLink: null,
    }));
    const { user } = open();
    await press(user, 'Corrigir nome ou e-mail');
    const window = within(await dialog('Corrigir o convite'));
    await user.click(window.getByRole('button', { name: 'Salvar' }));
    expect(
      await window.findByText('Digite a sua senha para confirmar.'),
    ).toBeVisible();
    await user.type(
      window.getByLabelText('Sua senha, para confirmar'),
      'senha',
    );
    await user.click(window.getByRole('button', { name: 'Salvar' }));
    expect(await toast(/^Nome corrigido/)).toBeInTheDocument();
    expect(api.calls[0].body).toEqual({
      ...{ name: 'Simone Barros', email: 'simone@exemplo.com' },
      password: 'senha',
    });
  });

  it('mostra o convite ao atendente, sem os botões', async () => {
    open('julia');
    expect(
      await screen.findByText('Convite de quem vai ser titular'),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Reenviar o convite' }),
    ).toBeNull();
  });
});
