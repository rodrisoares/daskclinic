import {
  advance,
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
  type PersonOptions,
} from '../../../test/auth/auth-app';
import { Browser, outcome } from '../../../test/auth/browser';
import { totpCodeAt } from './totp';

const STEP = 30_000;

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
});

const codeOf = (secret: string) =>
  totpCodeAt(secret.replaceAll(' ', ''), Date.now());

/** Entra e liga o 2FA. O código usado não vale de novo: o relógio anda. */
async function withTwoFactor(options: PersonOptions = {}) {
  const user = t.owner(options);
  await browser.login(user.email, PASSWORD);
  const setup = await browser.post('/auth/two-factor/setup', {
    password: PASSWORD,
  });
  const secret = setup.body.secret as string;
  const enabled = await browser.post('/auth/two-factor/enable', {
    code: codeOf(secret),
  });
  advance(STEP);
  t.sent.length = 0;
  return {
    user,
    secret,
    recoveryCodes: enabled.body.recoveryCodes as string[],
  };
}

const ticketFor = async (email: string, from = browser) =>
  (await from.login(email, PASSWORD, { rememberMe: true })).body
    .ticket as string;
const enter = (ticket: string, code: string, from = browser) =>
  from.post('/auth/login/code', { ticket, code });

describe('ligar', () => {
  it('pede a senha, mostra o QR code e conclui com o primeiro código', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    const start = (password?: string) =>
      browser.post('/auth/two-factor/setup', { password });

    expect(outcome(await start())).toBe('400 INVALID_PASSWORD');
    expect(outcome(await start('Errada-1'))).toBe('400 INVALID_PASSWORD');
    const { body } = await start(PASSWORD);
    expect(body.secret).toMatch(/^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$/);
    expect(body.otpauthUrl).toContain('issuer=DaskClinic');
    expect(body.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    const stored = String(t.prisma.userTwoFactor.rows[0].secretEncrypted);
    expect(stored).not.toContain(String(body.secret).replaceAll(' ', ''));

    const enable = (code: string) =>
      browser.post('/auth/two-factor/enable', { code });
    expect(outcome(await enable('000000'))).toBe('400 TWO_FACTOR_CODE_INVALID');
    const status = async () => (await browser.get('/auth/two-factor')).body;
    expect(await status()).toMatchObject({ enabled: false });
    const done = await enable(codeOf(String(body.secret)));
    expect(done.body.recoveryCodes).toHaveLength(10);
    for (const code of done.body.recoveryCodes as string[]) {
      expect(code).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    }
    expect(await status()).toMatchObject({
      enabled: true,
      recoveryCodesLeft: 10,
    });
    expect(await t.mails()).toEqual([
      `${email}: Verificação em duas etapas ativada na DaskClinic`,
    ]);
    expect(outcome(await enable('000000'))).toBe(
      '409 TWO_FACTOR_ALREADY_ENABLED',
    );
    expect(outcome(await start(PASSWORD))).toBe(
      '409 TWO_FACTOR_ALREADY_ENABLED',
    );
  });

  it('dois pedidos juntos: só um liga', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    const { body } = await browser.post('/auth/two-factor/setup', {
      password: PASSWORD,
    });
    const code = codeOf(String(body.secret));
    const enable = () => browser.post('/auth/two-factor/enable', { code });

    const results = await Promise.all([enable(), enable()]);

    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await t.mails()).toHaveLength(1);
  });

  it('sem o 2FA, não há códigos para trocar', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    expect(
      outcome(
        await browser.post('/auth/two-factor/recovery-codes', {
          password: PASSWORD,
          code: '1',
        }),
      ),
    ).toBe('409 TWO_FACTOR_NOT_ENABLED');
    expect((await browser.get('/auth/two-factor')).body).toEqual({
      enabled: false,
      enabledAt: null,
      recoveryCodesLeft: 0,
      recoveryCodesGeneratedAt: null,
    });
  });

  it('sem começar, ou refeita em outra aba, pede para começar de novo', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    const enable = (code: string) =>
      browser.post('/auth/two-factor/enable', { code });
    expect(outcome(await enable('123456'))).toBe(
      '409 TWO_FACTOR_SETUP_MISSING',
    );

    const setup = () =>
      browser.post('/auth/two-factor/setup', { password: PASSWORD });
    const first = await setup();
    await setup();
    expect(outcome(await enable(codeOf(String(first.body.secret))))).toBe(
      '400 TWO_FACTOR_CODE_INVALID',
    );
  });
});

describe('entrar com o código', () => {
  it('a senha não abre a sessão: falta o código, que vale uma vez', async () => {
    const { user, secret } = await withTwoFactor();
    browser.jar.clear();

    const ticket = await ticketFor(user.email);
    expect(browser.jar.size).toBe(0);
    const code = codeOf(secret);
    const res = await enter(ticket, `${code.slice(0, 3)} ${code.slice(3)}`);
    expect(outcome(res)).toBe('200');
    expect(res.body.session?.twoFactorEnabled).toBe(true);
    expect(res.cookies[1].maxAge).toBe(604_800);

    expect(outcome(await enter(ticket, code))).toBe(
      '401 TWO_FACTOR_TICKET_INVALID',
    );
    expect(outcome(await enter(await ticketFor(user.email), code))).toBe(
      '400 TWO_FACTOR_CODE_INVALID',
    );
  });

  it('um código de recuperação entra uma vez, e a pessoa é avisada', async () => {
    const { user, recoveryCodes } = await withTwoFactor();
    const [code] = recoveryCodes;

    expect(
      outcome(await enter(await ticketFor(user.email), code.toUpperCase())),
    ).toBe('200');
    expect(outcome(await enter(await ticketFor(user.email), code))).toBe(
      '400 TWO_FACTOR_CODE_INVALID',
    );
    expect((await browser.get('/auth/two-factor')).body.recoveryCodesLeft).toBe(
      9,
    );
    expect(await t.mails()).toEqual([
      `${user.email}: Um código de recuperação da DaskClinic foi usado`,
    ]);
  });

  it('cinco erros ou 5 minutos encerram a etapa', async () => {
    const { user, secret } = await withTwoFactor();
    const ticket = await ticketFor(user.email);
    for (const left of [4, 3, 2, 1]) {
      const res = await enter(ticket, '000000');
      expect(res.body.error?.details).toEqual({ attemptsLeft: left });
    }
    expect(outcome(await enter(ticket, '000000'))).toBe(
      '401 TWO_FACTOR_TICKET_INVALID',
    );
    expect(outcome(await enter(ticket, codeOf(secret)))).toBe(
      '401 TWO_FACTOR_TICKET_INVALID',
    );

    const late = await ticketFor(user.email);
    advance(5 * 60_000);
    // Um vale novo tira os vencidos da memória.
    await ticketFor(user.email);
    expect(outcome(await enter(late, codeOf(secret)))).toBe(
      '401 TWO_FACTOR_TICKET_INVALID',
    );
  });

  it('dez códigos errados na conta, de vários lugares, param por 15 minutos', async () => {
    const { user, secret } = await withTwoFactor();
    for (let i = 0; i < 2; i += 1) {
      const thief = new Browser(t.app, `198.51.100.${i}`);
      const ticket = await ticketFor(user.email, thief);
      for (let n = 0; n < 5; n += 1) await enter(ticket, '000000', thief);
    }

    const res = await enter(await ticketFor(user.email), codeOf(secret));

    expect(outcome(res)).toBe('429 RATE_LIMITED');
    expect(res.body.error?.details).toEqual({ retryInSeconds: 900 });
    expect(await t.mails()).toEqual([
      `${user.email}: Alguém usou a sua senha da DaskClinic`,
    ]);
    advance(15 * 60_000);
    expect(
      outcome(await enter(await ticketFor(user.email), codeOf(secret))),
    ).toBe('200');
  });

  it('a conta desativada no meio não entra', async () => {
    const { user, secret } = await withTwoFactor();
    const ticket = await ticketFor(user.email);
    t.prisma.user.rows[0].isActive = false;

    expect(outcome(await enter(ticket, codeOf(secret)))).toBe(
      '403 ACCOUNT_DISABLED',
    );
  });

  it('trocar a senha no meio derruba a etapa', async () => {
    const { user, secret } = await withTwoFactor();
    const ticket = await ticketFor(user.email, new Browser(t.app));
    await browser.post('/auth/password/change', {
      currentPassword: PASSWORD,
      newPassword: 'Outra-senha2',
    });

    expect(outcome(await enter(ticket, codeOf(secret)))).toBe(
      '401 TWO_FACTOR_TICKET_INVALID',
    );
  });
});

describe('desligar e trocar os códigos', () => {
  it('pedem a senha e um código', async () => {
    const { user, secret, recoveryCodes } = await withTwoFactor();
    const renew = (code: string, password = PASSWORD) =>
      browser.post('/auth/two-factor/recovery-codes', { password, code });
    const disable = (code: string) =>
      browser.post('/auth/two-factor/disable', { password: PASSWORD, code });

    expect(outcome(await renew(codeOf(secret), 'Errada-1'))).toBe(
      '400 INVALID_PASSWORD',
    );
    expect(outcome(await renew('000000'))).toBe('400 TWO_FACTOR_CODE_INVALID');
    const { body } = await renew(codeOf(secret));
    expect(body.recoveryCodes).toHaveLength(10);
    expect(outcome(await disable(recoveryCodes[0]))).toBe(
      '400 TWO_FACTOR_CODE_INVALID',
    );
    expect(outcome(await disable((body.recoveryCodes as string[])[0]))).toBe(
      '204',
    );
    expect(outcome(await disable('000000'))).toBe('409 TWO_FACTOR_NOT_ENABLED');
    expect((await browser.login(user.email, PASSWORD)).body.status).toBe(
      'SIGNED_IN',
    );
    expect(await t.mails()).toEqual([
      `${user.email}: Novos códigos de recuperação da DaskClinic`,
      `${user.email}: Verificação em duas etapas desligada na DaskClinic`,
    ]);
  });
});

it('acertar a senha não zera a contagem de quem chuta o código', async () => {
  const { user } = await withTwoFactor();
  const disable = () =>
    browser.post('/auth/two-factor/disable', {
      password: PASSWORD,
      code: '000000',
    });
  for (let i = 0; i < 4; i += 1) {
    expect(outcome(await disable())).toBe('400 TWO_FACTOR_CODE_INVALID');
  }
  expect(outcome(await disable())).toBe('401 SESSION_ENDED');
  expect(await t.mails()).toEqual([
    `${user.email}: Uma sessão da sua conta da DaskClinic foi encerrada`,
  ]);
});

describe('equipe da plataforma', () => {
  it('configura o 2FA no primeiro acesso, sem repetir a senha, e não o desliga', async () => {
    const { email } = t.person({ platformRole: 'ATTENDANT' });
    const { body } = await browser.login(email, PASSWORD);
    expect(body.session).toMatchObject({
      pending: 'SETUP_TWO_FACTOR',
      clinics: [],
    });
    expect(outcome(await browser.get('/auth/sessions'))).toBe(
      '403 TWO_FACTOR_SETUP_REQUIRED',
    );

    const setup = await browser.post('/auth/two-factor/setup', {});
    await browser.post('/auth/two-factor/enable', {
      code: codeOf(String(setup.body.secret)),
    });

    expect((await browser.get('/auth/session')).body.pending).toBeNull();
    expect(
      outcome(
        await browser.post('/auth/two-factor/disable', {
          password: PASSWORD,
          code: '1',
        }),
      ),
    ).toBe('403 TWO_FACTOR_MANDATORY');
  });
});
