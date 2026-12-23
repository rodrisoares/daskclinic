import {
  advance,
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../../test/auth/auth-app';
import { Browser, outcome } from '../../../test/auth/browser';

const MINUTE = 60_000;
const NEW = 'ana.nova@exemplo.com';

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

const start = (newEmail = NEW, password = PASSWORD) =>
  browser.post('/account/email-change', { newEmail, password });
const confirm = (code: string) =>
  browser.post('/account/email-change/confirm', { code });
const resend = () => browser.post('/account/email-change/resend');
const pending = async () =>
  (await browser.get('/account/email-change')).body.pending;
/** O código do último e-mail. */
const code = async () => {
  await t.settle();
  return /^\d{6}$/m.exec(t.sent.at(-1)?.text ?? '')?.[0] ?? '';
};
const wrong = (right: string) => (right === '111111' ? '222222' : '111111');
const actions = () => t.prisma.auditLog.rows.map((row) => row.action);

async function signedIn() {
  const user = t.owner();
  await browser.login(user.email, PASSWORD);
  return user;
}

describe('dados pessoais', () => {
  it('muda o nome e o celular, e registra só quais mudaram', async () => {
    const { id } = await signedIn();
    const save = (body: object) => browser.patch('/account/profile', body);

    const first = await save({
      name: '  Ana   Lima Souza ',
      phone: '(11) 98402-7716',
    });
    expect(first.body.user).toMatchObject({
      id,
      name: 'Ana Lima Souza',
      phone: '11984027716',
    });
    expect(t.prisma.auditLog.rows.at(-1)).toMatchObject({
      action: 'account.profile_updated',
      details: { fields: ['name', 'phone'] },
    });
    expect(JSON.stringify(t.prisma.auditLog.rows)).not.toContain('Souza');

    const before = actions().length;
    await save({ name: 'Ana Lima Souza', phone: '11984027716' });
    await save({ name: 'Ana Lima Souza' });
    expect(actions()).toHaveLength(before);

    const cleared = await save({ name: 'Ana Lima Souza', phone: '' });
    expect(cleared.body.user).toMatchObject({ phone: null });
  });

  it('grava só o que veio, sem desfazer o que outra aba salvou', async () => {
    await signedIn();
    const save = (body: object) => browser.patch('/account/profile', body);
    await save({ name: 'Ana Souza' });
    const res = await save({ phone: '(11) 98765-1234' });
    expect(res.body.user).toMatchObject({
      name: 'Ana Souza',
      phone: '11987651234',
    });
    expect(t.prisma.auditLog.rows.at(-1)).toMatchObject({
      details: { fields: ['phone'] },
    });
    const before = actions().length;
    expect(outcome(await save({}))).toBe('200');
    expect(actions()).toHaveLength(before);
  });

  it.each([
    [{ name: null }, 'name'],
    [{ name: '   ' }, 'name'],
    [{ name: 5 }, 'name'],
    [{ name: 'x'.repeat(121) }, 'name'],
    [{ name: 'Ana', phone: '1133334444' }, 'phone'],
    [{ name: 'Ana', phone: '(01) 98402-7716' }, 'phone'],
    [{ name: 'Ana', phone: 11984027716 }, 'phone'],
  ])('recusa %j', async (body, field) => {
    await signedIn();
    const res = await browser.patch('/account/profile', body);
    expect(outcome(res)).toBe('400 VALIDATION_ERROR');
    expect(Object.keys(res.body.error?.details.fields as object)).toEqual([
      field,
    ]);
  });
});

it('o tema e o menu ficam na conta, cada um por si', async () => {
  const { email } = await signedIn();
  const save = (body: object) => browser.patch('/account/preferences', body);
  expect(outcome(await save({ theme: 'DARK' }))).toBe('204');
  expect(outcome(await save({ sidebarCollapsed: true }))).toBe('204');
  expect(outcome(await save({ theme: 'AUTO' }))).toBe('400 VALIDATION_ERROR');

  const other = new Browser(t.app, '198.51.100.1');
  const { body } = await other.login(email, PASSWORD);
  expect(body.session?.user).toMatchObject({
    theme: 'DARK',
    sidebarCollapsed: true,
  });
});

describe('trocar o e-mail', () => {
  it('só vale com o código: os outros aparelhos saem e o antigo é avisado', async () => {
    const { email } = await signedIn();
    const phone = new Browser(t.app, '198.51.100.1');
    await phone.login(email, PASSWORD);
    await t.settle();
    t.sent.length = 0;

    const { body } = await start(' Ana.Nova@Exemplo.com ');
    expect(body.pending).toEqual({
      newEmail: NEW,
      expiresAt: '2026-12-22T12:15:00.000Z',
      attemptsLeft: 5,
      resendInSeconds: 60,
      sendsLeft: 2,
    });
    expect(await pending()).toEqual(body.pending);
    const right = await code();
    expect(t.sent.at(-1)).toMatchObject({ to: NEW });
    expect(t.sent.at(-1)?.subject).not.toContain(right);
    expect(JSON.stringify(t.prisma.emailChangeRequest.rows)).not.toContain(
      right,
    );
    // Até lá, vale o antigo.
    expect(
      outcome(await new Browser(t.app, '192.0.2.1').login(NEW, PASSWORD)),
    ).toBe('401 INVALID_CREDENTIALS');

    const done = await confirm(`${right.slice(0, 3)} ${right.slice(3)}`);
    expect(outcome(done)).toBe('200');
    expect(done.body.user).toMatchObject({ email: NEW });
    expect(await pending()).toBeNull();
    expect(outcome(await browser.get('/auth/session'))).toBe('200');
    expect(outcome(await phone.get('/auth/session'))).toBe('401 SESSION_ENDED');
    expect(await t.mails()).toEqual([
      `${NEW}: Confirme o seu e-mail novo na DaskClinic`,
      `${email}: O e-mail da sua conta da DaskClinic foi trocado`,
    ]);
    expect(t.prisma.notification.rows.at(-1)).toMatchObject({
      kind: 'security.email_changed',
      body: 'Seu e-mail de acesso foi trocado em 22/12, 09:00.',
    });
    expect(actions()).toContain('account.email_changed');
    expect(outcome(await confirm(right))).toBe('409 EMAIL_CHANGE_MISSING');
    expect(outcome(await browser.login(NEW, PASSWORD))).toBe('200');
  });

  it('pede a senha, e a 5ª errada encerra a sessão', async () => {
    await signedIn();
    for (let i = 0; i < 4; i += 1) {
      expect(outcome(await start(NEW, 'Errada-1'))).toBe(
        '400 INVALID_PASSWORD',
      );
    }
    expect(outcome(await start(NEW, 'Errada-1'))).toBe('401 SESSION_ENDED');
    expect(t.prisma.emailChangeRequest.rows).toEqual([]);
  });

  it.each(['sem-arroba', 7, null])('recusa o e-mail %j', async (newEmail) => {
    await signedIn();
    const res = await browser.post('/account/email-change', {
      newEmail,
      password: PASSWORD,
    });
    expect(outcome(res)).toBe('400 VALIDATION_ERROR');
  });

  it('recusa o mesmo e-mail, sem gastar um envio', async () => {
    const { email } = await signedIn();
    expect(outcome(await start(email.toUpperCase()))).toBe(
      '400 EMAIL_UNCHANGED',
    );
    expect(outcome(await start())).toBe('200');
  });

  it('o e-mail de outra conta responde igual, e só o dono dele fica sabendo', async () => {
    await signedIn();
    const { email: taken } = t.owner();

    const { body } = await start(taken);
    expect(body.pending).toMatchObject({ newEmail: taken, attemptsLeft: 5 });
    const res = await confirm('123456');
    expect(outcome(res)).toBe('400 EMAIL_CODE_INVALID');
    expect(await t.mails()).toEqual([
      `${taken}: Tentaram usar o seu e-mail na DaskClinic`,
    ]);
  });

  it('cinco erros matam o código, e não a sessão: outro código vale', async () => {
    await signedIn();
    await start();
    const first = await code();
    for (const attemptsLeft of [4, 3, 2, 1, 0]) {
      const res = await confirm(wrong(first));
      expect(outcome(res)).toBe('400 EMAIL_CODE_INVALID');
      expect(res.body.error?.details).toEqual({ attemptsLeft });
    }
    expect(outcome(await confirm(first))).toBe('400 EMAIL_CODE_EXPIRED');
    expect(await pending()).toMatchObject({ attemptsLeft: 0 });

    advance(MINUTE);
    expect((await resend()).body.pending).toMatchObject({ attemptsLeft: 5 });
    expect(outcome(await confirm(await code()))).toBe('200');
  });

  it('tentativas juntas não ganham chances', async () => {
    await signedIn();
    await start();
    const bad = wrong(await code());
    await Promise.all(Array.from({ length: 3 }, () => confirm(bad)));
    expect(
      Number(t.prisma.emailChangeRequest.rows[0].attempts),
    ).toBeGreaterThan(0);
    const right = await code();
    const both = await Promise.all([confirm(right), confirm(right)]);
    expect(both.filter(({ status }) => status === 200)).toHaveLength(1);
  });

  it('o código vence em 15 minutos', async () => {
    await signedIn();
    await start();
    const right = await code();
    advance(15 * MINUTE);
    await browser.post('/auth/refresh');
    expect(await pending()).toMatchObject({
      attemptsLeft: 0,
      resendInSeconds: 0,
    });
    expect(outcome(await confirm(right))).toBe('400 EMAIL_CODE_EXPIRED');
  });

  it('60 segundos entre envios e 3 por hora, mesmo cancelando', async () => {
    await signedIn();
    await start();
    const soon = await resend();
    expect(outcome(soon)).toBe('429 RATE_LIMITED');
    expect(soon.body.error?.details).toEqual({ retryInSeconds: 60 });
    const old = await code();
    advance(MINUTE);
    await resend();
    expect(outcome(await confirm(old))).toBe('400 EMAIL_CODE_INVALID');

    advance(MINUTE);
    expect(outcome(await browser.del('/account/email-change'))).toBe('204');
    expect(outcome(await resend())).toBe('409 EMAIL_CHANGE_MISSING');
    const third = await start('outro@exemplo.com');
    expect(third.body.pending).toMatchObject({
      sendsLeft: 0,
      resendInSeconds: 58 * 60,
    });
    advance(MINUTE);
    const fourth = await resend();
    expect(outcome(fourth)).toBe('429 RATE_LIMITED');
    expect(fourth.body.error?.message).toContain('3 códigos');
    advance(57 * MINUTE);
    await browser.post('/auth/refresh');
    expect(outcome(await resend())).toBe('200');
  });

  it('começar outra derruba a anterior', async () => {
    await signedIn();
    await start();
    const first = await code();
    advance(MINUTE);
    await start('outro@exemplo.com');
    expect(outcome(await confirm(first))).toBe('400 EMAIL_CODE_INVALID');
    expect(await pending()).toMatchObject({ newEmail: 'outro@exemplo.com' });
  });
});

describe('não fui eu, na troca de e-mail', () => {
  const token = async () => {
    await t.settle();
    const mail = t.sent.findLast(({ text }) => text.includes('nao-fui-eu#'));
    return /nao-fui-eu#token=([\w-]+)/.exec(mail?.text ?? '')?.[1] ?? '';
  };
  const change = async (to: string) => {
    await start(to);
    await confirm(await code());
    return token();
  };
  const undo = (link: string) =>
    browser.post('/auth/password/not-me', { token: link });

  it('volta o e-mail antigo, encerra tudo e leva a criar outra senha', async () => {
    const { email } = await signedIn();
    const link = await change(NEW);

    const { body } = await browser.post('/auth/password/not-me/preview', {
      token: link,
    });
    expect(body).toEqual({
      kind: 'email',
      requestedBy: null,
      browser: 'Chrome',
      os: 'Windows 10/11',
      ip: '203.0.113.7',
      createdAt: '2026-12-22T12:00:00.000Z',
      oldEmail: email,
      newEmail: NEW,
    });

    const results = await Promise.all([undo(link), undo(link)]);
    expect(results.map(outcome).sort()).toEqual([
      '200',
      '400 NOT_ME_LINK_INVALID',
    ]);
    expect(actions()).toContain('account.email_restored');
    expect(outcome(await browser.get('/auth/session'))).toBe(
      '401 SESSION_ENDED',
    );
    expect(outcome(await browser.login(NEW, PASSWORD))).toBe(
      '401 INVALID_CREDENTIALS',
    );
    expect(outcome(await browser.login(email, PASSWORD))).toBe(
      '403 PASSWORD_LOCKED',
    );
    const { resetToken } = results.find(({ status }) => status === 200)!.body;
    await browser.post('/auth/password/reset', {
      token: resetToken,
      newPassword: 'Outra-senha2',
    });
    expect(outcome(await browser.login(email, 'Outra-senha2'))).toBe('200');
  });

  it('duas trocas seguidas: o link da primeira devolve o e-mail de antes', async () => {
    const { email } = await signedIn();
    const first = await change('b@exemplo.com');
    advance(MINUTE);
    const second = await change('c@exemplo.com');

    // Quem invadiu usa o seu link, e o de quem é a conta continua valendo.
    expect(outcome(await undo(second))).toBe('200');
    expect(outcome(await undo(first))).toBe('200');
    expect(t.prisma.user.rows[0].email).toBe(email);
  });

  it('desfazer a primeira derruba o link da segunda', async () => {
    await signedIn();
    const first = await change('b@exemplo.com');
    advance(MINUTE);
    const second = await change('c@exemplo.com');
    await undo(first);
    expect(outcome(await undo(second))).toBe('400 NOT_ME_LINK_INVALID');
  });

  it('o e-mail antigo fica guardado por 24 horas', async () => {
    const { email } = await signedIn();
    const link = await change(NEW);
    const thief = t.owner();
    const other = new Browser(t.app, '198.51.100.1');
    await other.login(thief.email, PASSWORD);
    const ask = () =>
      other.post('/account/email-change', {
        newEmail: email,
        password: PASSWORD,
      });
    await ask();
    expect((await t.mails()).at(-1)).toContain('Tentaram usar');

    advance(24 * 60 * MINUTE);
    expect(outcome(await undo(link))).toBe('400 NOT_ME_LINK_INVALID');
    await other.login(thief.email, PASSWORD);
    await ask();
    expect((await t.mails()).at(-1)).toContain('Confirme o seu e-mail novo');
  });
});
