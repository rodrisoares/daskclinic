import {
  advance,
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { Browser, FRONT, outcome } from '../../test/auth/browser';

const MINUTE = 60_000;
const WRONG = 'Senha-errada1';

let t: AuthApp;
let browser: Browser;
beforeEach(async () => {
  freezeClock();
  t = await createAuthApp();
  browser = new Browser(t.app);
});
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('entrar', () => {
  it('abre a sessão, com a clínica única e as permissões do papel', async () => {
    const user = t.owner({ email: 'ana@exemplo.com' });

    const res = await browser.login(' ANA@exemplo.com ', PASSWORD);

    expect(outcome(res)).toBe('200');
    expect(res.body.status).toBe('SIGNED_IN');
    expect(res.body.session).toMatchObject({
      user: { id: user.id, email: 'ana@exemplo.com', platformRole: null },
      pending: null,
      twoFactorEnabled: false,
      activeClinicId: res.body.session?.clinics[0].id,
    });
    expect(res.body.session?.permissions?.['clinic.subscription']).toBe('ALL');
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2b\$/);
    expect(outcome(await browser.get('/auth/session'))).toBe('200');
    expect(t.prisma.clinicMember.rows[0].lastAccessAt).toEqual(new Date());
    expect(t.prisma.session.rows[0]).toMatchObject({
      browser: 'Chrome',
      os: 'Windows 10/11',
      ip: '203.0.113.7',
    });
  });

  it('sem "manter conectado", os cookies acabam com o navegador', async () => {
    const { email } = t.owner();

    const { cookies } = await browser.login(email, PASSWORD);

    expect(cookies).toEqual([
      expect.objectContaining({
        name: 'dc_access',
        path: '/api',
        httpOnly: true,
        sameSite: 'Strict',
      }),
      expect.objectContaining({ name: 'dc_refresh', path: '/api/auth' }),
      expect.objectContaining({ name: 'dc_device', httpOnly: true }),
    ]);
    expect(
      cookies.filter((cookie) => 'maxAge' in cookie).map(({ name }) => name),
    ).toEqual(['dc_device']);
    expect(cookies.some((cookie) => 'secure' in cookie)).toBe(false);
  });

  it('com "manter conectado", duram 7 dias', async () => {
    const { email } = t.owner();

    const { cookies } = await browser.login(email, PASSWORD, {
      rememberMe: true,
    });

    expect(cookies.map((cookie) => cookie.maxAge)).toEqual([
      900, 604_800, 31_536_000,
    ]);
  });

  it('a resposta não diz se o e-mail existe', async () => {
    const { email } = t.owner();

    const wrong = await browser.login(email, WRONG);
    const unknown = await browser.login('ninguem@exemplo.com', WRONG);

    expect(outcome(wrong)).toBe('401 INVALID_CREDENTIALS');
    expect(unknown.body.error).toEqual(wrong.body.error);
  });

  it.each([
    ['conta desativada', { isActive: false }],
    ['sem vínculo ativo', {}],
  ])('%s: só quem acerta a senha fica sabendo', async (name, options) => {
    const user = name === 'sem vínculo ativo' ? t.person() : t.owner(options);

    expect(outcome(await browser.login(user.email, WRONG))).toBe(
      '401 INVALID_CREDENTIALS',
    );
    expect(outcome(await browser.login(user.email, PASSWORD))).toBe(
      '403 ACCOUNT_DISABLED',
    );
    expect(browser.jar.size).toBe(0);
  });

  it('recusa um pedido de outro site e um sem origem', async () => {
    const { email } = t.owner();
    const payload = { email, password: PASSWORD };
    const from = (headers: Record<string, string | undefined>) =>
      browser.send('POST', '/auth/login', payload, headers);

    for (const headers of [
      { origin: 'https://outro.com' },
      { origin: 'http://localhost:3000', 'sec-fetch-site': 'same-site' },
      { origin: FRONT, 'sec-fetch-site': 'cross-site' },
      { origin: undefined },
    ]) {
      expect(outcome(await from(headers))).toBe('403 CSRF_INVALID');
    }
    expect(
      outcome(
        await from({ origin: undefined, 'sec-fetch-site': 'same-origin' }),
      ),
    ).toBe('200');
  });

  it('confere os campos, em português', async () => {
    const res = await browser.login('ana', '');

    expect(outcome(res)).toBe('400 VALIDATION_ERROR');
    expect(res.body.error?.details.fields).toEqual({
      email: ['E-mail inválido.'],
      password: ['Obrigatório.'],
    });
  });
});

describe('bloqueio', () => {
  const fail = async (email: string, times: number, from = browser) => {
    let last = '';
    for (let i = 0; i < times; i += 1) {
      last = outcome(await from.login(email, WRONG));
    }
    return last;
  };

  it('cada senha errada diz quantas tentativas restam', async () => {
    const { email } = t.owner();
    const left: unknown[] = [];
    for (let i = 0; i < 4; i += 1) {
      const { body } = await browser.login(email, WRONG);
      left.push(body.error?.details.attemptsLeft);
    }
    expect(left).toEqual([4, 3, 2, 1]);
  });

  it('a 5ª senha errada bloqueia por 30 minutos, com um código', async () => {
    const { email } = t.owner();

    expect(await fail(email, 4)).toBe('401 INVALID_CREDENTIALS');
    const res = await browser.login(email, WRONG);
    const again = await browser.login(email, PASSWORD);

    expect(outcome(res)).toBe('429 LOGIN_LOCKED');
    expect(res.body.error?.details).toEqual({
      unlockAt: '2026-12-22T12:30:00.000Z',
      retryInSeconds: 1800,
      supportCode: expect.stringMatching(
        /^BLQ-[0-9A-Z]{4}-[0-9A-Z]{2}$/,
      ) as unknown,
    });
    expect(res.headers['retry-after']).toBe('1800');
    expect(again.body.error).toEqual(res.body.error);

    advance(30 * MINUTE);
    expect(outcome(await browser.login(email, PASSWORD))).toBe('200');
  });

  it('vale só para o endereço de quem errou', async () => {
    const { email } = t.owner();
    await fail(email, 5);

    const elsewhere = new Browser(t.app, '198.51.100.9');
    expect(outcome(await elsewhere.login(email, PASSWORD))).toBe('200');
    expect(outcome(await browser.login(email, PASSWORD))).toBe(
      '429 LOGIN_LOCKED',
    );
  });

  it('um e-mail que não existe bloqueia igual', async () => {
    expect(await fail('ninguem@exemplo.com', 5)).toBe('429 LOGIN_LOCKED');
  });

  it('muitas tentativas ao mesmo tempo não passam de 5', async () => {
    const { email } = t.owner();

    const results = await Promise.all(
      Array.from({ length: 12 }, () => browser.login(email, WRONG)),
    );

    const refused = results.filter(({ status }) => status === 401);
    expect(refused).toHaveLength(4);
  });

  it('a senha certa zera a contagem', async () => {
    const { email } = t.owner();
    await fail(email, 4);
    await browser.login(email, PASSWORD);

    expect(await fail(email, 4)).toBe('401 INVALID_CREDENTIALS');
  });

  it('na 20ª falha da hora, de vários endereços, avisa a pessoa uma vez', async () => {
    const { email } = t.owner();

    for (let i = 0; i < 6; i += 1) {
      await fail(email, 4, new Browser(t.app, `198.51.100.${i}`));
    }

    expect(await t.mails()).toEqual([
      `${email}: Tentativas de entrar na sua conta da DaskClinic`,
    ]);
  });
});

describe('captcha', () => {
  const reply = (body: object, ok = true) =>
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok,
      status: ok ? 200 : 503,
      json: () => body,
    } as never);
  let email: string;
  beforeEach(async () => {
    process.env.TURNSTILE_SECRET_KEY = 'segredo';
    ({ email } = t.owner());
    for (let i = 0; i < 2; i += 1) {
      const { body } = await browser.login(email, WRONG);
      expect(body.error?.details.captchaRequired).toBe(false);
    }
    const { body } = await browser.login(email, WRONG);
    expect(body.error?.details.captchaRequired).toBe(true);
  });

  it('depois de 3 erros, exige a verificação antes da senha', async () => {
    const fetch = reply({ success: true });

    expect(outcome(await browser.login(email, PASSWORD))).toBe(
      '400 CAPTCHA_REQUIRED',
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(
      outcome(await browser.login(email, PASSWORD, { captchaToken: 'ok' })),
    ).toBe('200');
    const body = fetch.mock.calls[0][1]?.body as URLSearchParams;
    expect(Object.fromEntries(body)).toEqual({
      secret: 'segredo',
      response: 'ok',
      remoteip: '203.0.113.7',
    });
  });

  it.each([
    [['timeout-or-duplicate']],
    [['invalid-input-secret']],
    [undefined],
  ])('recusada (%s), não deixa tentar', async (codes) => {
    reply({ success: false, 'error-codes': codes });

    expect(
      outcome(await browser.login(email, PASSWORD, { captchaToken: 'x' })),
    ).toBe('400 CAPTCHA_REQUIRED');
  });

  it('a rede de um IPv6 não vai para a Cloudflare', async () => {
    const fetch = reply({ success: true });
    const ipv6 = new Browser(t.app, '2001:db8::1');
    for (let i = 0; i < 3; i += 1) await ipv6.login(email, WRONG);

    await ipv6.login(email, PASSWORD, { captchaToken: 'ok' });

    const body = fetch.mock.calls[0][1]?.body as URLSearchParams;
    expect(body.has('remoteip')).toBe(false);
  });

  it('com a Cloudflare fora do ar, deixa tentar', async () => {
    reply({}, false);
    expect(
      outcome(await browser.login(email, WRONG, { captchaToken: 'x' })),
    ).toBe('401 INVALID_CREDENTIALS');

    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('sem rede'));
    expect(
      outcome(await browser.login(email, PASSWORD, { captchaToken: 'x' })),
    ).toBe('200');
  });
});

describe('senha temporária', () => {
  it('a troca é obrigatória, e o resto fica fechado até lá', async () => {
    const boss = t.person();
    const { email } = t.owner({
      mustChangePassword: true,
      tempPasswordExpiresAt: new Date(Date.now() + 60 * MINUTE),
      tempPasswordSetById: boss.id,
    });

    const { body } = await browser.login(email, PASSWORD);

    expect(body.session?.pending).toBe('CHANGE_PASSWORD');
    expect(body.session?.tempPassword).toEqual({
      expiresAt: '2026-12-22T13:00:00.000Z',
      setByName: 'Ana Lima',
    });
    expect(outcome(await browser.get('/auth/sessions'))).toBe(
      '403 PASSWORD_CHANGE_REQUIRED',
    );
    const change = (newPassword: string) =>
      browser.post('/auth/password/change', {
        currentPassword: PASSWORD,
        newPassword,
      });
    expect(outcome(await change(PASSWORD))).toBe('400 PASSWORD_REUSED');
    expect(outcome(await change('Outra-senha2'))).toBe('204');
    expect((await browser.get('/auth/session')).body.pending).toBeNull();
    expect(outcome(await browser.get('/auth/sessions'))).toBe('200');
  });

  it('vencida, não entra, e diz a quem pedir outra', async () => {
    const boss = t.person();
    const { email } = t.owner({
      mustChangePassword: true,
      tempPasswordExpiresAt: new Date(Date.now() - 1),
      tempPasswordSetById: boss.id,
    });

    const res = await browser.login(email, PASSWORD);

    expect(outcome(res)).toBe('403 TEMP_PASSWORD_EXPIRED');
    expect(res.body.error?.details).toEqual({
      expiredAt: '2026-12-22T11:59:59.999Z',
      setById: boss.id,
      setByName: 'Ana Lima',
      clinicName: t.prisma.clinic.rows[0].name,
    });
  });

  it('vencida, de quem não tem mais quem a criou nem clínica', async () => {
    const { email } = t.person({
      platformRole: 'ATTENDANT',
      mustChangePassword: true,
      tempPasswordExpiresAt: new Date(Date.now() - 1),
    });

    const { body } = await browser.login(email, PASSWORD);

    expect(body.error?.details).toMatchObject({
      setByName: null,
      clinicName: null,
    });
  });

  it('se vence com a tela aberta, também não troca', async () => {
    const { email } = t.owner({
      mustChangePassword: true,
      tempPasswordExpiresAt: new Date(Date.now() + MINUTE),
    });
    await browser.login(email, PASSWORD);
    advance(2 * MINUTE);

    expect(
      outcome(
        await browser.post('/auth/password/change', {
          currentPassword: PASSWORD,
          newPassword: 'Outra-senha2',
        }),
      ),
    ).toBe('403 TEMP_PASSWORD_EXPIRED');
  });
});
