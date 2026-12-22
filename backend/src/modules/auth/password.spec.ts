import {
  advance,
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { Browser, outcome } from '../../test/auth/browser';
import { passwordProblems } from './strong-password';

const NEW = 'Outra-senha2';
const MINUTE = 60_000;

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

const forgot = (email: string) =>
  browser.post('/auth/password/forgot', { email });
const reset = (token: string, newPassword = NEW) =>
  browser.post('/auth/password/reset', { token, newPassword });
/** O token do último e-mail. */
const token = async () => {
  await t.settle();
  return /#token=([\w-]+)/.exec(t.sent.at(-1)?.text ?? '')?.[1] ?? '';
};

describe('esqueci a senha', () => {
  it('manda o link, que cria a senha uma vez e encerra as sessões', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);

    expect((await forgot(email)).body).toEqual({
      retryInSeconds: 60,
      requestsLeft: 2,
    });
    const link = await token();
    expect(t.sent[0].html).toContain(
      `href="http://localhost:5173/redefinir-senha#token=${link}"`,
    );
    expect(JSON.stringify(t.prisma.user.rows)).not.toContain(link);
    const preview = () =>
      browser.post('/auth/password/reset/preview', { token: link });
    expect((await preview()).body).toEqual({ email });

    expect(outcome(await reset(link))).toBe('204');
    expect(t.prisma.user.rows[0].emailVerifiedAt).toEqual(new Date());
    expect(outcome(await reset(link))).toBe('400 RESET_LINK_INVALID');
    expect(outcome(await preview())).toBe('400 RESET_LINK_INVALID');
    expect(outcome(await browser.get('/auth/session'))).toBe(
      '401 SESSION_ENDED',
    );
    expect(outcome(await browser.login(email, PASSWORD))).toBe(
      '401 INVALID_CREDENTIALS',
    );
    expect(outcome(await browser.login(email, NEW))).toBe('200');
    expect((await t.mails()).at(-1)).toBe(
      `${email}: A sua senha da DaskClinic foi alterada`,
    );
  });

  it('dois pedidos juntos com o mesmo link: vale um', async () => {
    const { email } = t.owner();
    await forgot(email);
    const link = await token();

    const results = await Promise.all([reset(link), reset(link, 'Terceira-3')]);

    expect(results.map(outcome).sort()).toEqual([
      '204',
      '400 RESET_LINK_INVALID',
    ]);
  });

  it('responde igual sem conta ou com a conta desativada, e não manda nada', async () => {
    const real = await forgot(t.owner().email);
    const inactive = await forgot(t.owner({ isActive: false }).email);
    const unknown = await forgot('ninguem@exemplo.com');

    expect(unknown.body).toEqual(real.body);
    expect(inactive.body).toEqual(real.body);
    expect(await t.mails()).toHaveLength(1);
  });

  it('espera 60 segundos entre pedidos e aceita 3 por hora', async () => {
    const email = 'ninguem@exemplo.com';
    await forgot(email);
    const soon = await forgot(email);
    expect(outcome(soon)).toBe('429 RATE_LIMITED');
    expect(soon.body.error?.details.retryInSeconds).toBe(60);

    for (const left of [1, 0]) {
      advance(MINUTE);
      const { body } = await forgot(email);
      expect(body.requestsLeft).toBe(left);
      // Depois do último, a espera é até a hora acabar.
      expect(body.retryInSeconds).toBe(left === 0 ? 58 * 60 : 60);
    }
    advance(MINUTE);
    const fourth = await forgot(email);
    expect(outcome(fourth)).toBe('429 RATE_LIMITED');
    expect(fourth.body.error?.message).toContain('3 vezes');
    expect(fourth.body.error?.details.retryInSeconds).toBe(57 * 60);
    advance(57 * MINUTE);
    expect(outcome(await forgot(email))).toBe('200');
  });

  it('o link vence em 1 hora, e um pedido novo derruba o anterior', async () => {
    const { email } = t.owner();
    await forgot(email);
    const first = await token();
    advance(MINUTE);
    await forgot(email);
    const second = await token();

    expect(outcome(await reset(first))).toBe('400 RESET_LINK_INVALID');
    advance(60 * MINUTE);
    expect(outcome(await reset(second))).toBe('400 RESET_LINK_INVALID');
  });

  it('solta o bloqueio do login', async () => {
    const { email } = t.owner();
    for (let i = 0; i < 5; i += 1) await browser.login(email, 'Errada-1');
    expect(outcome(await browser.login(email, PASSWORD))).toBe(
      '429 LOGIN_LOCKED',
    );
    await forgot(email);
    await reset(await token());

    expect(outcome(await browser.login(email, NEW))).toBe('200');
  });
});

describe('trocar a senha', () => {
  const change = (currentPassword: string, newPassword = NEW) =>
    browser.post('/auth/password/change', { currentPassword, newPassword });

  it('fica nesta sessão e encerra as outras', async () => {
    const { email } = t.owner();
    const phone = new Browser(t.app, '198.51.100.1');
    await phone.login(email, PASSWORD);
    await browser.login(email, PASSWORD);

    expect(outcome(await change(PASSWORD))).toBe('204');

    expect(outcome(await browser.get('/auth/session'))).toBe('200');
    expect(outcome(await phone.get('/auth/session'))).toBe('401 SESSION_ENDED');
    expect(await t.mails()).toEqual([
      `${email}: Novo acesso à sua conta da DaskClinic`,
      `${email}: A sua senha da DaskClinic foi alterada`,
    ]);
  });

  it('sem "sair dos outros aparelhos", eles continuam', async () => {
    const { email } = t.owner();
    const phone = new Browser(t.app, '198.51.100.1');
    await phone.login(email, PASSWORD);
    await browser.login(email, PASSWORD);

    const res = await browser.post('/auth/password/change', {
      currentPassword: PASSWORD,
      newPassword: NEW,
      signOutOthers: false,
    });

    expect(outcome(res)).toBe('204');
    expect(outcome(await phone.get('/auth/session'))).toBe('200');
  });

  it('duas trocas juntas: vale uma', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);

    const results = await Promise.all([
      change(PASSWORD),
      change(PASSWORD, 'Terceira-3'),
    ]);

    expect(results.map(outcome).sort()).toEqual([
      '204',
      '400 INVALID_PASSWORD',
    ]);
  });

  it('a 5ª senha errada encerra a sessão e avisa', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);

    for (let i = 0; i < 4; i += 1) {
      expect(outcome(await change('Errada-1'))).toBe('400 INVALID_PASSWORD');
    }
    expect(outcome(await change('Errada-1'))).toBe('401 SESSION_ENDED');
    expect(outcome(await change(PASSWORD))).toBe('401 SESSION_ENDED');
    expect(await t.mails()).toEqual([
      `${email}: Uma sessão da sua conta da DaskClinic foi encerrada`,
    ]);
  });

  it('encerrada por 5 erros, quem entra de novo começa do zero', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    for (let i = 0; i < 5; i += 1) await change('Errada-1');

    await browser.login(email, PASSWORD);
    expect(outcome(await change('Errada-1'))).toBe('400 INVALID_PASSWORD');
    expect(outcome(await change(PASSWORD))).toBe('204');
  });

  it('erros juntos não passam do limite, e o aviso sai uma vez', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);

    const results = await Promise.all(
      Array.from({ length: 8 }, () => change('Errada-1')),
    );

    expect(results.filter(({ status }) => status === 400)).toHaveLength(4);
    expect(await t.mails()).toHaveLength(1);
  });

  it('a senha fraca é recusada, dizendo o que falta', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);

    const { body } = await change(PASSWORD, 'senha');

    expect(body.error?.details.fields).toEqual({
      newPassword: [
        'A senha precisa ter: 8 caracteres ou mais; uma letra maiúscula; um número; um símbolo, como ! @ # $.',
      ],
    });
  });
});

it.each([
  ['Senha-forte1', 0],
  ['Ação-çedo1', 0],
  ['Senha forte1', 1],
  ['Sf-1', 1],
  [`Aa1-${'x'.repeat(68)}`, 0],
  [`Aa1-${'x'.repeat(69)}`, 1],
  [undefined, 5],
])('política de senha: %s', (password, problems) => {
  expect(passwordProblems(password)).toHaveLength(problems);
});
