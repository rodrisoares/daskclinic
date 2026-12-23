import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import { api } from '@/lib/api/client';
import type { SessionView } from '@/lib/session/session-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';

type User = ReturnType<typeof renderApp>['user'];
type Reply = Response | (() => Response);

/** Responde a um POST, uma resposta por vez, e guarda o que foi mandado. */
function onPost(path: string, ...replies: Reply[]) {
  const sent: unknown[] = [];
  let next = 0;
  server.use(
    http.post(apiUrl(path), async ({ request }) => {
      const text = await request.text();
      sent.push(text ? JSON.parse(text) : null);
      const reply = replies[Math.min(next++, replies.length - 1)];
      return typeof reply === 'function' ? reply() : reply.clone();
    }),
  );
  return sent;
}

const noContent = () => new HttpResponse(null, { status: 204 });
const signedIn = (session: SessionView) =>
  HttpResponse.json({ status: 'SIGNED_IN', session });
const onSession = (session: SessionView) =>
  server.use(
    http.get(apiUrl('/auth/session'), () => HttpResponse.json(session)),
  );
const button = (name: string | RegExp) => screen.getByRole('button', { name });

async function typeLogin(user: User, password = 'Modelo#2026') {
  const email = screen.getByLabelText<HTMLInputElement>('E-mail');
  if (!email.value) await user.type(email, 'ana@exemplo.com');
  await user.type(screen.getByLabelText('Senha'), password);
  await user.click(button('Entrar'));
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('login', () => {
  const wrong = (attemptsLeft: number, captchaRequired = false) =>
    apiErrorResponse(
      401,
      'INVALID_CREDENTIALS',
      'E-mail ou senha incorretos.',
      { attemptsLeft, captchaRequired },
    );

  it('confere os campos antes de mandar', async () => {
    const { user } = renderApp('/entrar');
    await user.click(button('Entrar'));
    expect(await screen.findByText('Digite o seu e-mail.')).toBeVisible();
    expect(screen.getByText('Digite a sua senha.')).toBeVisible();
    await user.type(screen.getByLabelText('E-mail'), 'ana');
    expect(
      await screen.findByText('Confira o e-mail: falta o @ ou o domínio.'),
    ).toBeVisible();
  });

  it('entra, com "Manter conectado" marcado de início', async () => {
    const sent = onPost('/auth/login', signedIn(SESSIONS.ana));
    const { user, path } = renderApp('/entrar');
    await typeLogin(user);
    await waitFor(() => expect(path()).toBe('/app/inicio'));
    expect(sent).toEqual([
      { email: 'ana@exemplo.com', password: 'Modelo#2026', rememberMe: true },
    ]);
  });

  it('a explicação do "Manter conectado" segue a marca', async () => {
    const { user } = renderApp('/entrar');
    expect(screen.getByText(/aberta por 7 dias/)).toBeVisible();
    await user.click(screen.getByLabelText(/^Manter conectado/));
    expect(screen.getByText(/12 horas sem uso/)).toBeVisible();
  });

  it('conta as tentativas, no plural e no singular, e limpa a senha', async () => {
    onPost('/auth/login', wrong(2), wrong(1));
    const { user } = renderApp('/entrar');
    await typeLogin(user, 'errada');
    expect(await screen.findByText(/Restam 2 tentativas antes/)).toBeVisible();
    expect(screen.getByLabelText('Senha')).toHaveValue('');
    expect(screen.getByLabelText('E-mail')).toHaveValue('ana@exemplo.com');
    await typeLogin(user, 'errada');
    expect(await screen.findByText(/Resta 1 tentativa antes/)).toBeVisible();
  });

  it('bloqueada, mostra o código; no horário, o formulário volta', async () => {
    onPost(
      '/auth/login',
      apiErrorResponse(429, 'LOGIN_LOCKED', 'x', {
        retryInSeconds: 1,
        supportCode: 'BLQ-ABC123',
      }),
    );
    const { user } = renderApp('/entrar');
    await typeLogin(user, 'errada');
    expect(
      await screen.findByRole('heading', {
        name: 'Entrada bloqueada por 30 minutos',
      }),
    ).toBeVisible();
    expect(screen.getByText('BLQ-ABC123')).toBeVisible();

    const email = await screen.findByLabelText('E-mail', {}, { timeout: 3000 });
    expect(email).toHaveValue('ana@exemplo.com');
    expect(screen.getByLabelText('Senha')).toHaveValue('');
  });

  it('com a senha bloqueada, leva a criar outra com o e-mail preenchido', async () => {
    onPost(
      '/auth/login',
      apiErrorResponse(
        403,
        'PASSWORD_LOCKED',
        'Esta senha foi bloqueada por segurança. Crie uma senha nova para entrar.',
      ),
    );
    const { user, path } = renderApp('/entrar');
    await typeLogin(user);
    await screen.findByText(/^Esta senha foi bloqueada por segurança/);
    await user.click(
      screen.getByRole('link', { name: 'Criar uma senha nova' }),
    );
    expect(path()).toBe('/esqueci-a-senha');
    expect(screen.getByLabelText('E-mail')).toHaveValue('ana@exemplo.com');
  });

  it('os links sem destino avisam', async () => {
    const { user, path } = renderApp('/entrar');
    await user.click(button('Ajuda'));
    expect(
      await screen.findByText('Ainda não disponível nesta versão.'),
    ).toBeVisible();
    expect(path()).toBe('/entrar');
  });

  it('com o captcha ligado, espera a prova e usa uma por tentativa', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'chave');
    let prove = (_token: string) => {};
    const remove = vi.fn();
    const render = vi.fn(
      (_container: HTMLElement, options: { callback: typeof prove }) => {
        prove = options.callback;
        return 'w';
      },
    );
    vi.stubGlobal('turnstile', { render, remove });
    // O jsdom não baixa o script: quem o põe na página diz que carregou.
    const append = document.head.append.bind(document.head);
    vi.spyOn(document.head, 'append').mockImplementation((...nodes) => {
      append(...nodes);
      nodes.forEach(
        (node) =>
          node instanceof HTMLScriptElement &&
          node.dispatchEvent(new Event('load')),
      );
    });
    const sent = onPost('/auth/login', wrong(3, true), wrong(2, true));

    const { user } = renderApp('/entrar');
    await typeLogin(user, 'errada');
    expect(await screen.findByText(/pedimos esta verificação/)).toBeVisible();
    await waitFor(() => expect(render).toHaveBeenCalledOnce());

    await typeLogin(user, 'errada');
    expect(
      await screen.findByText('Marque a verificação para entrar.'),
    ).toBeVisible();
    expect(sent).toHaveLength(1);

    prove('prova');
    await user.click(button('Entrar'));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toMatchObject({ captchaToken: 'prova' });
    await waitFor(() => expect(render).toHaveBeenCalledTimes(2));
    expect(remove).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
});

describe('verificação em duas etapas', () => {
  const state = { ticket: 't', email: 'julia@exemplo.com' };
  const open = () => renderApp({ pathname: '/verificacao', state });

  it('sem a senha antes, volta ao login', () => {
    expect(renderApp('/verificacao').path()).toBe('/entrar');
  });

  it('o login leva a ela, e o código certo entra', async () => {
    onPost(
      '/auth/login',
      HttpResponse.json({ status: 'TWO_FACTOR', ticket: 'tk' }),
    );
    const sent = onPost('/auth/login/code', signedIn(SESSIONS.julia));
    const { user, path } = renderApp('/entrar');
    await typeLogin(user);
    await user.type(await screen.findByLabelText('Código do app'), '12 34a56');
    await user.click(button('Confirmar e entrar'));
    await waitFor(() => expect(path()).toBe('/plataforma/chamados'));
    expect(sent).toEqual([{ ticket: 'tk', code: '123456' }]);
  });

  it('formata o código de recuperação', async () => {
    const sent = onPost('/auth/login/code', signedIn(SESSIONS.julia));
    const { user } = open();
    await user.click(button('Sem o celular? Use um código de recuperação'));
    const field = screen.getByLabelText('Código de recuperação');
    await user.type(field, 'x7pm');
    await user.click(button('Confirmar e entrar'));
    expect(await screen.findByText(/no formato XXXX-XXXX/)).toBeVisible();
    await user.type(field, '4qxb');
    expect(field).toHaveValue('X7PM-4QXB');
    await user.click(button('Confirmar e entrar'));
    await waitFor(() =>
      expect(sent).toEqual([{ ticket: 't', code: 'X7PM-4QXB' }]),
    );
  });

  it('conta os erros, e no 5º manda para a senha', async () => {
    const invalid = (attemptsLeft: number) =>
      apiErrorResponse(400, 'TWO_FACTOR_CODE_INVALID', 'x', { attemptsLeft });
    onPost(
      '/auth/login/code',
      invalid(2),
      invalid(1),
      apiErrorResponse(401, 'TWO_FACTOR_TICKET_INVALID', 'Esta etapa venceu.'),
    );
    const { user, path } = open();
    const field = screen.getByLabelText('Código do app');
    const attempt = async () => {
      await user.type(field, '000000');
      await user.click(button('Confirmar e entrar'));
    };
    await attempt();
    expect(await screen.findByText(/Restam 2 tentativas;/)).toBeVisible();
    await attempt();
    expect(await screen.findByText(/Resta 1 tentativa;/)).toBeVisible();
    await attempt();
    expect(await screen.findByText(/Foram 5 tentativas erradas/)).toBeVisible();

    await user.click(screen.getByRole('link', { name: 'Voltar para a senha' }));
    expect(path()).toBe('/entrar');
    expect(screen.getByLabelText('E-mail')).toHaveValue('julia@exemplo.com');
  });
});

describe('esqueci a senha', () => {
  const answer = (retryInSeconds: number) =>
    HttpResponse.json({ retryInSeconds, requestsLeft: 1 });

  it('leva o e-mail do login, confirma e conta a espera', async () => {
    const sent = onPost('/auth/password/forgot', answer(60));
    const { user } = renderApp('/entrar');
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await user.click(screen.getByRole('link', { name: 'Esqueci a senha' }));
    await user.click(
      await screen.findByRole('button', { name: 'Enviar o link' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Confira o seu e-mail' }),
    ).toBeVisible();
    expect(button('Reenviar o link')).toBeDisabled();
    expect(screen.getByText(/pedir de novo em (1:00|0:59)/)).toBeVisible();
    expect(sent).toEqual([{ email: 'ana@exemplo.com' }]);

    await user.click(button('Usar outro e-mail'));
    expect(screen.getByLabelText('E-mail')).toHaveValue('');
  });

  it('reenvia; no 3º pedido da hora, mostra o horário', async () => {
    onPost('/auth/password/forgot', answer(0), answer(3000));
    const { user } = renderApp('/esqueci-a-senha');
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await user.click(button('Enviar o link'));
    await user.click(
      await screen.findByRole('button', { name: 'Reenviar o link' }),
    );
    expect(await screen.findByText(/^Pedido enviado de novo/)).toBeVisible();
    expect(
      screen.getByText(/Peça de novo a partir das \d\d:\d\d\./),
    ).toBeVisible();
  });

  it('se o limite já acabou antes, a recusa também vira o horário', async () => {
    onPost(
      '/auth/password/forgot',
      answer(0),
      apiErrorResponse(429, 'RATE_LIMITED', 'x', { retryInSeconds: 900 }),
    );
    const { user } = renderApp('/esqueci-a-senha');
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await user.click(button('Enviar o link'));
    await user.click(
      await screen.findByRole('button', { name: 'Reenviar o link' }),
    );
    expect(await screen.findByText(/a partir das/)).toBeVisible();
  });
});

describe('criar uma senha nova pelo link', () => {
  const dead = apiErrorResponse(400, 'RESET_LINK_INVALID', 'x');
  const live = HttpResponse.json({ email: 'ana@exemplo.com' });

  it('sem token, ou com um vencido, oferece outro link', async () => {
    onPost('/auth/password/reset/preview', dead);
    const { unmount } = renderApp('/redefinir-senha');
    expect(screen.getByText('Este link não vale mais')).toBeVisible();
    unmount();
    renderApp('/redefinir-senha#token=velho');
    expect(await screen.findByText('Este link não vale mais')).toBeVisible();
  });

  it('mostra as regras, confere a repetição e salva', async () => {
    onPost('/auth/password/reset/preview', live);
    const sent = onPost('/auth/password/reset', noContent);
    const { user, path } = renderApp('/redefinir-senha#token=novo');
    const password = await screen.findByLabelText('Senha nova');
    const rules = within(screen.getByRole('list', { name: 'Regras da senha' }));
    expect(rules.getAllByText(/: falta/)).toHaveLength(5);

    await user.type(password, 'senhasemregra');
    await user.click(button('Salvar a senha nova'));
    expect(
      await screen.findByText(
        'A senha ainda não cumpre 3 regras da lista acima.',
      ),
    ).toBeVisible();
    expect(screen.getByText('Repita a senha nova.')).toBeVisible();

    await user.clear(password);
    await user.type(password, 'Nova#2027');
    expect(rules.queryByText(/: falta/)).toBeNull();
    await user.type(screen.getByLabelText('Repita a senha nova'), 'Nova#2028');
    await user.click(button('Salvar a senha nova'));
    expect(
      await screen.findByText(/As duas senhas não são iguais/),
    ).toBeVisible();
    await user.type(
      screen.getByLabelText('Repita a senha nova'),
      '{Backspace}7',
    );
    await user.click(button('Salvar a senha nova'));

    expect(
      await screen.findByRole('heading', { name: 'Senha alterada' }),
    ).toBeVisible();
    expect(sent).toEqual([{ token: 'novo', newPassword: 'Nova#2027' }]);
    await user.click(screen.getByRole('link', { name: 'Entrar' }));
    expect(path()).toBe('/entrar');
  });
});

describe('troca da senha temporária', () => {
  const pending: SessionView = {
    ...SESSIONS.fernanda,
    pending: 'CHANGE_PASSWORD',
    tempPassword: {
      expiresAt: '2026-12-23T12:30:00.000Z',
      setByName: 'Ana Lima',
    },
  };

  async function fill(user: User, current: string, next: string) {
    await user.type(screen.getByLabelText('Senha temporária'), current);
    await user.type(screen.getByLabelText('Senha nova'), next);
    await user.type(screen.getByLabelText('Repita a senha nova'), next);
    await user.click(button('Salvar e continuar'));
  }

  it('troca e abre o sistema', async () => {
    const sent = onPost('/auth/password/change', noContent);
    onSession(SESSIONS.fernanda);
    const { user, path } = renderApp('/entrar', { session: pending });
    expect(path()).toBe('/trocar-senha');
    expect(screen.getByText(/^Ana Lima criou o seu acesso/)).toBeVisible();
    await fill(user, 'Temp#2026', 'Nova#2027');
    await waitFor(() => expect(path()).toBe('/app/inicio'));
    expect(sent).toEqual([
      { currentPassword: 'Temp#2026', newPassword: 'Nova#2027' },
    ]);
  });

  it('não aceita a mesma senha, e diz quando a temporária está errada', async () => {
    onPost(
      '/auth/password/change',
      apiErrorResponse(400, 'INVALID_PASSWORD', 'Senha incorreta.'),
    );
    const { user } = renderApp('/trocar-senha', { session: pending });
    await fill(user, 'Temp#2026', 'Temp#2026');
    expect(
      await screen.findByText(
        'A senha nova precisa ser diferente da temporária.',
      ),
    ).toBeVisible();
    await user.type(screen.getByLabelText('Senha temporária'), 'x');
    await user.click(button('Salvar e continuar'));
    expect(await screen.findByText('Senha incorreta.')).toBeVisible();
  });

  it('vencida no login, diz a quem pedir outra', async () => {
    onPost(
      '/auth/login',
      apiErrorResponse(403, 'TEMP_PASSWORD_EXPIRED', 'x', {
        expiredAt: '2026-12-21T12:30:00.000Z',
        setById: 'ana',
        setByName: 'Ana Lima',
        clinicName: 'Clínica Modelo',
      }),
    );
    const { user, path } = renderApp('/entrar');
    await typeLogin(user);
    expect(
      await screen.findByRole('heading', { name: 'A senha temporária venceu' }),
    ).toBeVisible();
    expect(screen.getByText(/dono\(a\) da Clínica Modelo/)).toBeVisible();
    await user.click(screen.getByRole('link', { name: 'Voltar para entrar' }));
    expect(path()).toBe('/entrar');
  });
});

describe('escolha da clínica', () => {
  const pending: SessionView = {
    ...SESSIONS.ana,
    pending: 'CHOOSE_CLINIC',
    activeClinicId: null,
  };

  it('entra na escolhida', async () => {
    const { user, path } = renderApp('/entrar', { session: pending });
    expect(
      screen.getByRole('heading', {
        name: 'Olá, Ana. Em qual clínica você quer entrar?',
      }),
    ).toBeVisible();
    await user.click(button(/Jardins/));
    await waitFor(() => expect(path()).toBe('/app/inicio'));
    expect(
      await screen.findByRole('button', {
        name: /^Clínica Modelo Jardins, trocar/,
      }),
    ).toBeVisible();
  });

  it('abre também na aba parada, se a pessoa saiu e entrou de novo em outra', async () => {
    onSession(pending);
    server.use(
      http.get(apiUrl('/dados'), () =>
        apiErrorResponse(403, 'CLINIC_REQUIRED', 'Escolha a clínica.'),
      ),
    );
    const { user, path } = renderApp('/app/agenda', { as: 'ana' });
    await act(async () => {
      await api.get('/dados').catch(() => undefined);
    });
    await user.click(await screen.findByRole('button', { name: /Jardins/ }));
    await waitFor(() => expect(path()).toBe('/app/inicio'));
  });

  it('com uma clínica só, não abre', () => {
    expect(renderApp('/escolher-clinica', { as: 'carla' }).path()).toBe(
      '/app/inicio',
    );
  });

  it('"Entrar com outra conta" sai', async () => {
    const { user, path } = renderApp('/entrar', { session: pending });
    await user.click(button('Entrar com outra conta'));
    await waitFor(() => expect(path()).toBe('/entrar'));
  });
});

describe('verificação obrigatória da equipe', () => {
  const pending: SessionView = {
    ...SESSIONS.bruno,
    twoFactorEnabled: false,
    pending: 'SETUP_TWO_FACTOR',
  };
  const codes = Array.from({ length: 10 }, (_, index) => `AAAA-BBB${index}`);
  const setup = () =>
    HttpResponse.json({
      secret: 'ABCD EFGH',
      qrCodeDataUrl: 'data:image/png;base64,',
    });

  it('passa pelas três etapas, com uma chave só, e entra', async () => {
    const setups = onPost('/auth/two-factor/setup', setup);
    onPost(
      '/auth/two-factor/enable',
      apiErrorResponse(400, 'TWO_FACTOR_CODE_INVALID', 'x'),
      HttpResponse.json({ recoveryCodes: codes }),
    );
    onSession({ ...SESSIONS.bruno });
    const { user, path } = renderApp('/entrar', { session: pending });
    const writeText = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValue();

    await user.click(
      await screen.findByRole('button', { name: 'Copiar a chave' }),
    );
    expect(writeText).toHaveBeenCalledWith('ABCDEFGH');
    await user.click(button('Já li o QR code'));
    await user.click(button('Voltar'));
    await user.click(button('Já li o QR code'));

    const field = screen.getByLabelText('Código de 6 números do app');
    await user.type(field, '000000');
    await user.click(button('Verificar o código'));
    expect(await screen.findByText(/^Código incorreto\. Digite/)).toBeVisible();
    await user.clear(field);
    await user.type(field, '123456');
    await user.click(button('Verificar o código'));

    const list = await screen.findByRole('list', {
      name: 'Códigos de recuperação',
    });
    expect(within(list).getAllByRole('listitem')).toHaveLength(10);
    await user.click(button('Copiar os 10'));
    expect(writeText).toHaveBeenLastCalledWith(codes.join('\n'));
    await user.click(button('Concluir e entrar'));
    expect(
      await screen.findByText('Marque que guardou os códigos para entrar.'),
    ).toBeVisible();
    await user.click(
      screen.getByLabelText('Guardei os códigos em lugar seguro'),
    );
    await user.click(button('Concluir e entrar'));
    await waitFor(() => expect(path()).toBe('/plataforma/visao-geral'));
    expect(setups).toHaveLength(1);
  });

  it('baixa os códigos num arquivo de texto', async () => {
    onPost('/auth/two-factor/setup', setup);
    onPost(
      '/auth/two-factor/enable',
      HttpResponse.json({ recoveryCodes: codes }),
    );
    let file: Blob | undefined;
    URL.createObjectURL = (blob) => {
      file = blob as Blob;
      return 'blob:x';
    };
    URL.revokeObjectURL = () => undefined;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue();
    const { user } = renderApp('/entrar', { session: pending });
    await user.click(
      await screen.findByRole('button', { name: 'Já li o QR code' }),
    );
    await user.type(
      screen.getByLabelText('Código de 6 números do app'),
      '123456',
    );
    await user.click(button('Verificar o código'));
    await user.click(
      await screen.findByRole('button', { name: 'Baixar (.txt)' }),
    );
    expect(screen.getByText(/^Baixado: codigos-recuperacao/)).toBeVisible();
    expect(file?.size).toBeGreaterThan(100);
  });

  it('na etapa dos códigos, o Voltar pergunta antes', async () => {
    onPost('/auth/two-factor/setup', setup);
    onPost(
      '/auth/two-factor/enable',
      HttpResponse.json({ recoveryCodes: codes }),
    );
    onSession(SESSIONS.bruno);
    const { user, router, path } = renderApp('/esqueci-a-senha', {
      session: pending,
    });
    await act(() => router.navigate('/configurar-verificacao'));
    expect(button('Sair e configurar depois')).toBeVisible();
    await user.click(
      await screen.findByRole('button', { name: 'Já li o QR code' }),
    );
    await user.type(
      screen.getByLabelText('Código de 6 números do app'),
      '123456',
    );
    await user.click(button('Verificar o código'));
    await screen.findByText('AAAA-BBB0');
    expect(screen.queryByText('Sair e configurar depois')).toBeNull();

    await act(() => router.navigate(-1));
    await user.click(
      await screen.findByRole('button', { name: 'Voltar aos códigos' }),
    );
    expect(path()).toBe('/configurar-verificacao');
    const leave = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leave);
    expect(leave.defaultPrevented).toBe(true);

    await act(() => router.navigate(-1));
    await user.click(
      await screen.findByRole('button', { name: 'Sair mesmo assim' }),
    );
    await waitFor(() => expect(path()).toBe('/esqueci-a-senha'));
  });

  it('se a verificação já foi ligada em outro lugar, segue adiante', async () => {
    onPost(
      '/auth/two-factor/setup',
      apiErrorResponse(409, 'TWO_FACTOR_ALREADY_ENABLED', 'x'),
    );
    onSession(SESSIONS.bruno);
    const { path } = renderApp('/entrar', { session: pending });
    await waitFor(() => expect(path()).toBe('/plataforma/visao-geral'));
  });

  it('dá para sair e configurar depois', async () => {
    onPost('/auth/two-factor/setup', setup);
    const { user, path } = renderApp('/entrar', { session: pending });
    await user.click(button('Sair e configurar depois'));
    await waitFor(() => expect(path()).toBe('/entrar'));
  });
});

describe('2FA exigido pela clínica', () => {
  const required = { twoFactorRequiredSince: new Date().toISOString() };
  const pending: SessionView = {
    ...SESSIONS.fernanda,
    pending: 'SETUP_TWO_FACTOR',
    clinics: [{ ...SESSIONS.fernanda.clinics[0], ...required }],
  };
  const setup = () =>
    HttpResponse.json({
      secret: 'ABCD EFGH',
      qrCodeDataUrl: 'data:image/png;base64,',
    });

  it('conta quem exige, desde quando e quem desliga', async () => {
    onPost('/auth/two-factor/setup', setup);
    renderApp('/entrar', { session: pending });
    expect(
      await screen.findByRole('heading', { name: 'A clínica exige o 2FA' }),
    ).toBeVisible();
    expect(screen.getByText('Exigido pela Clínica Modelo')).toBeVisible();
    expect(
      screen.getByText(/^Desde hoje, .*, a Clínica Modelo pede .* recepção\./),
    ).toBeVisible();
    expect(screen.getByText(/Um dono ou uma dona da clínica/)).toBeVisible();
  });

  it('exigido por duas clínicas, diz as duas; de donos, só o suporte', async () => {
    onPost('/auth/two-factor/setup', setup);
    renderApp('/entrar', {
      session: {
        ...SESSIONS.ana,
        pending: 'SETUP_TWO_FACTOR',
        clinics: SESSIONS.ana.clinics.map((clinic) => ({
          ...clinic,
          ...required,
        })),
      },
    });
    expect(
      await screen.findByText(
        'Exigido por Clínica Modelo e Clínica Modelo Jardins',
      ),
    ).toBeVisible();
    expect(
      screen.getByText(/Só o suporte desliga o 2FA de donos/),
    ).toBeVisible();
  });

  it('ao reabrir a página, pede a senha antes do QR code', async () => {
    const setups = onPost(
      '/auth/two-factor/setup',
      apiErrorResponse(400, 'INVALID_PASSWORD', 'x'),
      setup(),
    );
    const { user } = renderApp('/entrar', {
      session: { ...pending, setupNeedsPassword: true },
    });
    const field = await screen.findByLabelText('Sua senha, para confirmar');
    expect(setups).toHaveLength(0);
    await user.type(field, 'errada');
    await user.click(button('Continuar'));
    expect(await screen.findByText('Senha incorreta.')).toBeVisible();
    await user.click(button('Continuar'));
    expect(
      await screen.findByRole('button', { name: 'Já li o QR code' }),
    ).toBeVisible();
    expect(setups).toHaveLength(2);
  });
});
