import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { InvitePreview } from '@/lib/session/session-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';

const LINK = '/convite#token=abc.def';
const PASSWORD = 'Modelo#2026-nova';
let invite: InvitePreview;
let calls: { path: string; body: unknown }[];

function answer(path: string, reply: () => Response) {
  server.use(
    http.post(apiUrl(`/auth/invite/${path}`), async ({ request }) => {
      calls.push({ path, body: await request.json() });
      return reply();
    }),
  );
}
const signedIn = () =>
  HttpResponse.json({ status: 'SIGNED_IN', session: SESSIONS.fernanda });
const done = () => new HttpResponse(null, { status: 204 });
const invalid = () =>
  apiErrorResponse(400, 'INVITE_INVALID', 'Este convite não vale mais.');

beforeEach(() => {
  calls = [];
  invite = {
    clinicName: 'Clínica Modelo',
    inviterName: 'Ana Lima',
    role: 'PROFESSIONAL',
    alsoAttends: false,
    name: 'Marina Castro',
    email: 'marina@exemplo.com',
    sentAt: '2026-12-08T15:00:00.000Z',
    expiresAt: '2026-12-15T15:00:00.000Z',
    isExpired: false,
    hasRequestedNew: false,
    isClinicLocked: false,
    hasAccount: false,
    becomesHolder: false,
    legalVersionIds: ['v1', 'v2'],
  };
  server.use(
    http.post(apiUrl('/auth/invite/preview'), () => HttpResponse.json(invite)),
  );
});

const heading = (name: string) => screen.findByRole('heading', { name });
const click = (
  user: ReturnType<typeof renderApp>['user'],
  role: 'button' | 'checkbox',
  name: RegExp | string,
) => screen.findByRole(role, { name }).then((item) => user.click(item));

describe('quem ainda não tem conta', () => {
  it('não supõe o gênero do nome da clínica', async () => {
    invite = { ...invite, clinicName: 'Espaço Vitta' };
    renderApp(LINK);
    await heading('Crie a sua conta');
    expect(screen.getByText(/convidou você/)).toHaveTextContent(
      'Ana Lima convidou você para Espaço Vitta',
    );
  });

  it('cria a conta com os dados do convite e entra', async () => {
    answer('accept', signedIn);
    const { user, path } = renderApp(LINK);
    await heading('Crie a sua conta');
    expect(
      screen.getByText('Enviado em 08/12/2026 · vale até 15/12/2026'),
    ).toBeVisible();
    expect(screen.getByLabelText('Seu nome')).toHaveValue('Marina Castro');
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('readonly');

    await click(user, 'button', /Criar conta e entrar/);
    expect(await screen.findByText('Crie uma senha.')).toBeVisible();
    expect(screen.getByText(/^Para criar a conta, aceite/)).toBeVisible();
    expect(calls).toEqual([]);

    await user.type(screen.getByLabelText('Crie uma senha'), PASSWORD);
    await click(user, 'checkbox', /Li e aceito/);
    await click(user, 'button', /Criar conta e entrar/);
    await waitFor(() => expect(path()).toMatch(/^\/app/));
    expect(calls).toEqual([
      {
        path: 'accept',
        body: {
          token: 'abc.def',
          name: 'Marina Castro',
          password: PASSWORD,
          acceptedVersionIds: ['v1', 'v2'],
        },
      },
    ]);
  });

  it('a conta que nasceu em outra aba troca para a senha', async () => {
    answer('accept', () => {
      invite = { ...invite, hasAccount: true };
      return apiErrorResponse(409, 'EMAIL_HAS_ACCOUNT', 'Já existe.');
    });
    const { user } = renderApp(LINK);
    await user.type(await screen.findByLabelText('Crie uma senha'), PASSWORD);
    await click(user, 'checkbox', /Li e aceito/);
    await click(user, 'button', /Criar conta e entrar/);
    expect(await heading('Entre para aceitar o convite')).toBeVisible();
  });

  it('o convite cancelado com a página aberta', async () => {
    answer('accept', invalid);
    const { user } = renderApp(LINK);
    await user.type(await screen.findByLabelText('Crie uma senha'), PASSWORD);
    await click(user, 'checkbox', /Li e aceito/);
    await click(user, 'button', /Criar conta e entrar/);
    expect(await heading('Este convite não vale mais')).toBeVisible();
  });

  it('os documentos que mudaram pedem o aceite de novo', async () => {
    let old = true;
    answer('accept', () => {
      if (!old) return signedIn();
      old = false;
      invite = { ...invite, legalVersionIds: ['v3'] };
      return apiErrorResponse(
        409,
        'LEGAL_VERSION_OUTDATED',
        'Os documentos mudaram.',
      );
    });
    const { user, path } = renderApp(LINK);
    await user.type(await screen.findByLabelText('Crie uma senha'), PASSWORD);
    await click(user, 'checkbox', /Li e aceito/);
    await click(user, 'button', /Criar conta e entrar/);
    expect(await screen.findByText('Os documentos mudaram.')).toBeVisible();
    expect(screen.getByLabelText('Crie uma senha')).toHaveValue(PASSWORD);
    await click(user, 'checkbox', /Li e aceito/);
    await click(user, 'button', /Criar conta e entrar/);
    await waitFor(() => expect(path()).toMatch(/^\/app/));
    expect(calls[1].body).toMatchObject({ acceptedVersionIds: ['v3'] });
  });
});

describe('quem já tem conta', () => {
  beforeEach(() => {
    invite = { ...invite, hasAccount: true };
  });

  const send = async (user: ReturnType<typeof renderApp>['user']) => {
    await user.type(await screen.findByLabelText('Sua senha'), 'minha senha');
    const box = screen.getByRole('checkbox', { name: /Li e aceito/ });
    if (!(box as HTMLInputElement).checked) await user.click(box);
    await click(user, 'button', /Entrar e aceitar o convite/);
  };

  it('pede a senha mesmo a quem está conectado', async () => {
    answer('accept-with-account', signedIn);
    const { user, path } = renderApp(LINK, { as: 'carla' });
    await send(user);
    await waitFor(() => expect(path()).toMatch(/^\/app/));
    expect(calls[0].body).toEqual({
      token: 'abc.def',
      password: 'minha senha',
      acceptedVersionIds: ['v1', 'v2'],
    });
  });

  it('a senha errada mostra as tentativas, e depois o bloqueio', async () => {
    let locked = false;
    answer('accept-with-account', () =>
      locked
        ? apiErrorResponse(429, 'LOGIN_LOCKED', 'Bloqueada.', {
            retryInSeconds: 1800,
            supportCode: 'ABC-123',
          })
        : apiErrorResponse(
            401,
            'INVALID_CREDENTIALS',
            'E-mail ou senha incorretos.',
            { attemptsLeft: 1 },
          ),
    );
    const { user } = renderApp(LINK);
    await send(user);
    expect(await screen.findByText(/Resta 1 tentativa/)).toBeVisible();
    expect(screen.getByLabelText('Sua senha')).toHaveValue('');
    locked = true;
    await send(user);
    expect(await heading('Entrada bloqueada por 30 minutos')).toBeVisible();
  });

  it('com o 2FA, o código termina o aceite', async () => {
    answer('accept-with-account', () =>
      HttpResponse.json({ status: 'TWO_FACTOR', ticket: 'tk' }),
    );
    answer('accept-with-code', signedIn);
    const { user, path } = renderApp(LINK);
    await send(user);
    await user.type(await screen.findByLabelText('Código do app'), '123456');
    await click(user, 'button', 'Confirmar e entrar');
    await waitFor(() => expect(path()).toMatch(/^\/app/));
    expect(calls[1].body).toEqual({
      token: 'abc.def',
      ticket: 'tk',
      code: '123456',
      acceptedVersionIds: ['v1', 'v2'],
    });
  });

  it('do código dá para voltar à senha', async () => {
    answer('accept-with-account', () =>
      HttpResponse.json({ status: 'TWO_FACTOR', ticket: 'tk' }),
    );
    answer('accept-with-code', invalid);
    const { user } = renderApp(LINK);
    await send(user);
    await click(user, 'button', 'Voltar para a senha');
    await send(user);
    await user.type(await screen.findByLabelText('Código do app'), '123456');
    await click(user, 'button', 'Confirmar e entrar');
    expect(await heading('Este convite não vale mais')).toBeVisible();
  });
});

describe('recusar e pedir de novo', () => {
  it('recusa com um clique', async () => {
    answer('decline', done);
    const { user } = renderApp(LINK);
    await click(user, 'button', /^Não é para mim/);
    expect(await heading('Convite recusado')).toBeVisible();
    expect(screen.getByText('Ana Lima recebe um aviso.')).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'Ir para a entrada' }),
    ).toBeVisible();
  });

  it('uma falha ao recusar aparece ali mesmo', async () => {
    answer('decline', () =>
      apiErrorResponse(400, 'QUALQUER', 'Não deu para recusar.'),
    );
    const { user } = renderApp(LINK);
    await click(user, 'button', /^Não é para mim/);
    expect(await screen.findByText('Não deu para recusar.')).toBeVisible();
    expect(await heading('Crie a sua conta')).toBeVisible();
  });

  it('o vencido pede outro, uma vez só', async () => {
    invite = { ...invite, isExpired: true };
    answer('request-new', done);
    const { user } = renderApp(LINK);
    await heading('Este convite venceu');
    await click(user, 'button', 'Pedir um convite novo a Ana Lima');
    expect(await screen.findByText('Pedido enviado.')).toBeVisible();
    expect(
      screen.queryByRole('button', {
        name: 'Pedir um convite novo a Ana Lima',
      }),
    ).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it('quem já pediu vê o pedido', async () => {
    invite = { ...invite, isExpired: true, hasRequestedNew: true };
    renderApp(LINK);
    expect(await screen.findByText('Pedido enviado.')).toBeVisible();
  });
});

describe('o link', () => {
  it('sem código ou sem valor, manda pedir outro', async () => {
    const { unmount } = renderApp('/convite');
    expect(await heading('Este convite não vale mais')).toBeVisible();
    unmount();
    server.use(http.post(apiUrl('/auth/invite/preview'), invalid));
    renderApp(LINK);
    expect(await heading('Este convite não vale mais')).toBeVisible();
  });
});

describe('a clínica em somente leitura', () => {
  const LOCKED = 'A clínica não está aceitando convites agora';

  it('só deixa recusar, mesmo com o convite vencido', async () => {
    invite = { ...invite, isClinicLocked: true, isExpired: true };
    answer('decline', done);
    const { user } = renderApp(LINK);
    await heading(LOCKED);
    expect(screen.getByText('Fale com quem convidou você.')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Criar|Pedir/ })).toBeNull();
    await click(user, 'button', /recusar o convite/);
    expect(await heading('Convite recusado')).toBeVisible();
  });

  it('parou com a página aberta', async () => {
    answer('accept', () => {
      invite = { ...invite, isClinicLocked: true };
      return apiErrorResponse(403, 'CLINIC_READ_ONLY', 'Só leitura.');
    });
    // A recusa faz a página conferir se há alguém no sistema.
    server.use(
      http.get(apiUrl('/auth/session'), () =>
        apiErrorResponse(401, 'UNAUTHORIZED', 'Entre de novo.'),
      ),
      http.post(apiUrl('/auth/refresh'), () =>
        apiErrorResponse(401, 'SESSION_ENDED', 'Entre de novo.'),
      ),
    );
    const { user } = renderApp(LINK, { session: null });
    await user.type(await screen.findByLabelText('Crie uma senha'), PASSWORD);
    await click(user, 'checkbox', /Li e aceito/);
    await click(user, 'button', /Criar conta e entrar/);
    expect(await heading(LOCKED)).toBeVisible();
  });
});

describe('o convite de quem vai ser titular', () => {
  beforeEach(() => {
    invite = {
      ...invite,
      inviterName: 'A equipe da DaskClinic',
      role: 'OWNER',
      becomesHolder: true,
      legalVersionIds: ['v1', 'v2', 'v3'],
    };
  });

  it('pede também o Contrato e fala do teste', async () => {
    answer('accept', signedIn);
    const { user } = renderApp(LINK);
    await heading('Crie a sua conta');
    expect(screen.getByText(/O teste grátis de 7 dias/)).toBeVisible();
    expect(
      screen.getByRole('link', { name: /^Contrato de tratamento/ }),
    ).toBeVisible();
    await click(user, 'button', /Criar conta e entrar/);
    expect(
      await screen.findByText(
        /^Para criar a conta, aceite .* e o Contrato de tratamento de dados\.$/,
      ),
    ).toBeVisible();
    await user.type(screen.getByLabelText('Crie uma senha'), PASSWORD);
    await click(user, 'checkbox', /Li e aceito/);
    await click(user, 'button', /Criar conta e entrar/);
    await waitFor(() =>
      expect(calls[0]?.body).toMatchObject({
        acceptedVersionIds: ['v1', 'v2', 'v3'],
      }),
    );
  });

  it('fala com quem já tem conta', async () => {
    invite = { ...invite, hasAccount: true };
    renderApp(LINK);
    await heading('Entre para aceitar o convite');
    expect(screen.getByText(/O teste grátis de 7 dias/)).toBeVisible();
  });

  it('pede outro convite à equipe', async () => {
    invite = { ...invite, isExpired: true };
    renderApp(LINK);
    expect(
      await screen.findByRole('button', {
        name: 'Pedir um convite novo à equipe da DaskClinic',
      }),
    ).toBeVisible();
    expect(
      screen.getByText(/^Ao pedir, avisamos a equipe da DaskClinic\. O/),
    ).toBeVisible();
  });
});
