import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type {
  ClinicHours,
  ClinicProfile,
} from '@/lib/clinic-settings/clinic-settings-api';
import { clinicHours, clinicProfile } from '@/test/clinic-settings';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { recordCalls } from '@/test/record-calls';
import { renderApp } from '@/test/render-app';
import { sessionIn } from '@/test/subscription';
import { stubResizeObserver } from '@/test/support';

const ROOT = '/app/configuracoes';
let profile: ClinicProfile;
let hours: ClinicHours;

beforeEach(() => {
  stubResizeObserver();
  Element.prototype.scrollIntoView = vi.fn();
  profile = clinicProfile();
  hours = clinicHours();
  server.use(
    http.get(apiUrl('/clinic-settings/profile'), () =>
      HttpResponse.json(profile),
    ),
    http.get(apiUrl('/clinic-settings/hours'), () => HttpResponse.json(hours)),
    http.get(apiUrl('/clinic-settings/parameters'), () =>
      HttpResponse.json({ arrivalAlertMinutes: 15 }),
    ),
    http.get(apiUrl('/clinic-settings/slug-check'), ({ request }) =>
      HttpResponse.json({
        status: request.url.endsWith('ocupado') ? 'TAKEN' : 'FREE',
      }),
    ),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const REVIEW = 'Ver o que muda e salvar';
const review = async (user: ReturnType<typeof renderApp>['user']) => {
  await user.click(await screen.findByRole('button', { name: REVIEW }));
  return within(await screen.findByRole('dialog', { name: /veja o que muda/ }));
};

describe('quem vê', () => {
  it.each(['clinica', 'horarios', 'parametros'])(
    'só dono abre %s',
    async (page) => {
      renderApp(`${ROOT}/${page}`, { as: 'fernanda' });
      await screen.findByRole('main');
      expect(screen.queryByText('Configurações')).toBeNull();
    },
  );
});

describe('dados da clínica', () => {
  const open = (options: Parameters<typeof renderApp>[1] = { as: 'ana' }) =>
    renderApp(`${ROOT}/clinica`, options);

  it('mostra o antes e o depois e manda só o que mudou', async () => {
    const { calls, answer } = recordCalls();
    answer('patch', '/clinic-settings/profile', () => {
      profile = clinicProfile({ number: '2000' });
      return profile;
    });
    const { user } = open();
    const number = await screen.findByLabelText('Número');
    expect(screen.queryByRole('button', { name: REVIEW })).toBeNull();
    await user.clear(number);
    await user.type(number, '2000');
    const dialog = await review(user);
    expect(dialog.getByText('1000')).toBeVisible();
    expect(dialog.getByText('2000')).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Salvar' }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: REVIEW })).toBeNull(),
    );
    expect(calls).toEqual([
      { path: '/clinic-settings/profile', body: { number: '2000' } },
    ]);
    expect(screen.getByLabelText('Número')).toHaveValue('2000');
  });

  it('a falha fica na janela, sem perder o que foi digitado', async () => {
    const { answer } = recordCalls();
    answer('patch', '/clinic-settings/profile', () =>
      apiErrorResponse(400, 'QUALQUER', 'Não deu agora.'),
    );
    const { user } = open();
    await user.type(await screen.findByLabelText('Complemento'), 'Sala 2');
    const dialog = await review(user);
    await user.click(dialog.getByRole('button', { name: 'Salvar' }));
    expect(await dialog.findByText('Não deu agora.')).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Voltar e revisar' }));
    expect(screen.getByLabelText('Complemento')).toHaveValue('Sala 2');
  });

  it('documento errado não abre a janela', async () => {
    const { user } = open();
    const field = await screen.findByLabelText('CNPJ', { selector: 'input' });
    await user.clear(field);
    await user.type(field, '11222333000100');
    await user.click(screen.getByRole('button', { name: REVIEW }));
    expect(await screen.findByText(/CNPJ inválido/)).toBeVisible();
    expect(screen.queryByRole('dialog', { name: /veja o que/ })).toBeNull();
  });

  it('trocar o nome no link pede a ciência', async () => {
    const { user } = open();
    const slug = await screen.findByLabelText('Nome no link');
    await user.clear(slug);
    await user.type(slug, 'ocupado');
    expect(await screen.findByText(/já é de outra clínica/)).toBeVisible();
    expect(screen.getByRole('button', { name: REVIEW })).toBeDisabled();
    await user.clear(slug);
    await user.type(slug, 'novo-nome');
    expect(await screen.findByText(/^Disponível/)).toBeVisible();
    const dialog = await review(user);
    const save = dialog.getByRole('button', { name: 'Salvar' });
    expect(save).toBeDisabled();
    await user.click(dialog.getByRole('checkbox'));
    expect(save).toBeEnabled();
  });

  it('sem trocas livres, o nome no link fica fechado e diz a data', async () => {
    profile = clinicProfile({
      slugChange: { left: 0, nextAt: '2027-02-01T15:00:00.000Z' },
    });
    open();
    expect(await screen.findByLabelText('Nome no link')).toBeDisabled();
    expect(screen.getByText(/fica livre em 01\/02\/2027/)).toBeVisible();
  });

  it('o CEP preenche o endereço, e o CEP salvo o traz de volta', async () => {
    server.use(
      http.get(apiUrl('/clinic-settings/postal-code/20040002'), () =>
        HttpResponse.json({
          ...{ status: 'FOUND', street: 'Avenida Rio Branco' },
          ...{ district: 'Centro', city: 'Rio de Janeiro', state: 'RJ' },
        }),
      ),
    );
    const { user } = open();
    const postalCode = await screen.findByLabelText('CEP');
    await user.clear(postalCode);
    await user.type(postalCode, '20040002');
    await waitFor(() =>
      expect(screen.getByLabelText('Rua')).toHaveValue('Avenida Rio Branco'),
    );
    expect(screen.getByLabelText('UF')).toHaveValue('RJ');
    await user.clear(postalCode);
    await user.type(postalCode, '01310100');
    await waitFor(() =>
      expect(screen.getByLabelText('Rua')).toHaveValue('Avenida Paulista'),
    );
  });

  it('CEP fora do ar: avisa e deixa preencher à mão', async () => {
    server.use(
      http.get(apiUrl('/clinic-settings/postal-code/20040002'), () =>
        HttpResponse.error(),
      ),
    );
    const { user } = open();
    const postalCode = await screen.findByLabelText('CEP');
    await user.clear(postalCode);
    await user.type(postalCode, '20040002');
    expect(await screen.findByText(/Preencha à mão\./)).toBeVisible();
    expect(screen.getByLabelText('Rua')).toHaveValue('Avenida Paulista');
  });

  it('"Para revisar agora" leva ao campo e some sem pendência', async () => {
    profile = clinicProfile({ phone: null });
    const { user } = open();
    await user.click(
      await screen.findByRole('button', { name: 'Preencher telefone' }),
    );
    expect(screen.getByLabelText('Telefone e WhatsApp')).toHaveFocus();
    expect(screen.getByText('1 item')).toBeVisible();
  });

  it('somente leitura: nada se edita', async () => {
    open({ session: sessionIn('READ_ONLY') });
    expect(await screen.findByLabelText('Nome da clínica')).toBeDisabled();
    expect(screen.getByLabelText('Nome no link')).toBeDisabled();
  });

  it('somente leitura: a lista do que revisar ainda leva ao botão do logo', async () => {
    profile = clinicProfile({ logo: null });
    const { user } = open({ session: sessionIn('READ_ONLY') });
    const [pending] = await screen.findAllByRole('button', {
      name: 'Enviar logo',
    });
    await user.click(pending);
    expect(document.querySelector('#logo-upload')).toHaveFocus();
  });

  it('o logo vale na hora, sem a barra', async () => {
    let type = '';
    profile = clinicProfile({ logo: null });
    server.use(
      http.put(apiUrl('/clinic-settings/logo'), ({ request }) => {
        type = request.headers.get('Content-Type') ?? '';
        profile = clinicProfile({ logo: { version: 'v2' } });
        return HttpResponse.json(profile);
      }),
    );
    const { user } = open();
    await screen.findByLabelText('Nome da clínica');
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0,
    ]);
    await user.upload(
      screen.getByTestId('image-input'),
      new File([png], 'logo.png', { type: 'image/png' }),
    );
    expect(
      (await screen.findByAltText('Logo da clínica')).getAttribute('src'),
    ).toContain('v=v2');
    expect(type).toBe('image/png');
    expect(screen.queryByRole('button', { name: REVIEW })).toBeNull();
  });
});

describe('horários e feriados', () => {
  it('abre o sábado, põe o intervalo e salva', async () => {
    const { calls, answer } = recordCalls();
    answer('patch', '/clinic-settings/hours', () => hours);
    const { user } = renderApp(`${ROOT}/horarios`, { as: 'ana' });
    await user.click(
      await screen.findByRole('switch', { name: 'Sábado: clínica aberta' }),
    );
    await user.click(
      screen.getByRole('button', { name: /intervalo .* no sábado/ }),
    );
    expect(
      screen.getByRole('switch', { name: 'Sábado: clínica aberta' }),
    ).toHaveFocus();
    const dialog = await review(user);
    expect(dialog.getByText('08:00–12:00 e 13:00–18:00')).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toEqual({
      week: [
        {
          weekday: 6,
          periods: [
            { opensAt: '08:00', closesAt: '12:00' },
            { opensAt: '13:00', closesAt: '18:00' },
          ],
        },
      ],
    });
  });

  it('horário errado trava o salvar', async () => {
    renderApp(`${ROOT}/horarios`, { as: 'ana' });
    fireEvent.change(
      await screen.findByLabelText('Segunda, período 1: fecha às'),
      { target: { value: '07:00' } },
    );
    expect(
      await screen.findByText(/Corrija o horário de Segunda/),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: REVIEW })).toBeDisabled();
  });

  it('cadastra um feriado e descarta', async () => {
    const { user } = renderApp(`${ROOT}/horarios`, { as: 'ana' });
    await screen.findByText('25/01/2027');
    const [addHoliday] = screen.getAllByRole('button', { name: 'Adicionar' });
    await user.click(addHoliday);
    expect(
      screen.getByText('Preencha a data e o nome do feriado.'),
    ).toBeVisible();
    fireEvent.change(screen.getByLabelText('Data'), {
      target: { value: '2027-07-09' },
    });
    await user.type(screen.getByLabelText('Nome do feriado'), 'Revolução');
    await user.click(addHoliday);
    expect(screen.getByText('09/07/2027')).toBeVisible();
    expect(screen.getByText('1 alteração não salva')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(screen.queryByText('09/07/2027')).toBeNull();
  });

  it('o que ficou sem Adicionar segura a janela de salvar', async () => {
    const { user } = renderApp(`${ROOT}/horarios`, { as: 'ana' });
    await user.click(
      await screen.findByRole('switch', { name: 'Sábado: clínica aberta' }),
    );
    await user.type(screen.getByLabelText('Motivo'), 'Obra');
    await user.click(screen.getByRole('button', { name: REVIEW }));
    expect(
      screen.getByText('Clique em Adicionar ou limpe os campos.'),
    ).toBeVisible();
    expect(screen.getByLabelText('De')).toHaveFocus();
    expect(screen.queryByRole('dialog', { name: /veja o que/ })).toBeNull();
    await user.clear(screen.getByLabelText('Motivo'));
    await review(user);
  });

  it('mostra 5 feriados e abre o resto', async () => {
    const { user } = renderApp(`${ROOT}/horarios`, { as: 'ana' });
    await user.click(
      await screen.findByRole('button', { name: /até dezembro de 2027/ }),
    );
    expect(screen.getByText('Independência do Brasil')).toBeVisible();
  });
});

describe('parâmetros e avisos', () => {
  it('mostra o efeito, recusa fora do limite e salva', async () => {
    const { calls, answer } = recordCalls();
    answer('patch', '/clinic-settings/parameters', () => ({
      arrivalAlertMinutes: 30,
    }));
    const { user } = renderApp(`${ROOT}/parametros`, { as: 'ana' });
    const field = await screen.findByLabelText('Paciente próxima do horário');
    expect(screen.getByText(/o aviso sai às 09:45/)).toBeVisible();
    await user.clear(field);
    await user.type(field, '61');
    expect(screen.getByText('Use de 5 a 60.')).toBeVisible();
    expect(screen.getByRole('button', { name: REVIEW })).toBeDisabled();
    await user.clear(field);
    await user.type(field, '30');
    const dialog = await review(user);
    await user.click(dialog.getByRole('button', { name: 'Salvar' }));
    await waitFor(() =>
      expect(calls.map(({ body }) => body)).toEqual([
        { arrivalAlertMinutes: 30 },
      ]),
    );
  });

  it('o que ainda não funciona fica desligado', async () => {
    renderApp(`${ROOT}/parametros`, { as: 'ana' });
    expect(
      await screen.findByLabelText('Paciente sumida depois de'),
    ).toBeDisabled();
    expect(
      screen.getByRole('switch', { name: 'Usar o controle de estoque' }),
    ).toBeDisabled();
  });
});
