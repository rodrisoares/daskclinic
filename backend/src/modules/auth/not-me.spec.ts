import {
  advance,
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { Browser, outcome } from '../../test/auth/browser';

const HOUR = 60 * 60_000;
const SUBJECT = 'Novo acesso à sua conta da DaskClinic';

let t: AuthApp;
let known: Browser;
beforeEach(async () => {
  freezeClock();
  t = await createAuthApp();
  known = new Browser(t.app);
});
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
});

const other = () => new Browser(t.app, '198.51.100.9');
const lastToken = async () => {
  await t.settle();
  return /nao-fui-eu#token=([\w-]+)/.exec(t.sent.at(-1)?.text ?? '')?.[1] ?? '';
};
const preview = (token: string) =>
  known.post('/auth/password/not-me/preview', { token });
const confirm = (token: string) =>
  known.post('/auth/password/not-me', { token });
const bodies = () => t.prisma.notification.rows.map((row) => row.body);

describe('aparelho novo', () => {
  it('a primeira entrada da conta não avisa, e a volta ao mesmo navegador também não', async () => {
    const { email } = t.owner();
    await known.login(email, PASSWORD);
    await known.post('/auth/logout');
    advance(HOUR);
    await known.login(email, PASSWORD);

    expect(await t.mails()).toEqual([]);
    expect(bodies()).toEqual([]);
  });

  it('um navegador novo avisa no e-mail e no sino, uma vez', async () => {
    const { email } = t.owner();
    await known.login(email, PASSWORD);
    const stranger = other();
    await stranger.login(email, PASSWORD);
    await stranger.login(email, PASSWORD);

    expect(await t.mails()).toEqual([`${email}: ${SUBJECT}`]);
    expect(t.sent[0].text).toContain('Endereço (IP): 198.51.100.9');
    expect(t.prisma.notification.rows).toEqual([
      expect.objectContaining({
        kind: 'security.new_device',
        category: 'security',
        title: 'Segurança',
        body: 'Novo acesso pelo Chrome no Windows, em 22/12, 09:00.',
        link: '/app/meu-perfil',
        isFixed: true,
      }),
    ]);
  });

  it('um aparelho sem identificação também avisa', async () => {
    const { email } = t.owner();
    await known.login(email, PASSWORD);
    await other().send(
      'POST',
      '/auth/login',
      { email, password: PASSWORD },
      { 'user-agent': undefined },
    );
    await t.settle();
    expect(bodies()).toEqual([
      'Novo acesso por um aparelho desconhecido, em 22/12, 09:00.',
    ]);
    expect(t.sent[0].text).toContain('Aparelho: desconhecido');
  });

  it('um cookie mal formado não vale como navegador conhecido', async () => {
    const { email } = t.owner();
    await known.login(email, PASSWORD);
    known.jar.set('dc_device', 'qualquer');
    await known.login(email, PASSWORD);

    expect(await t.mails()).toHaveLength(1);
    expect(known.jar.get('dc_device')).toMatch(/^[\w-]{43}$/);
  });

  it('em várias clínicas, uma cópia em cada, no fuso dela', async () => {
    const { id, email } = t.owner();
    const manaus = t.clinic('Manaus');
    Object.assign(manaus, { timezone: 'America/Manaus' });
    t.join(id, manaus.id, 'PROFESSIONAL');
    await known.login(email, PASSWORD);
    await other().login(email, PASSWORD);
    await t.settle();

    const rows = t.prisma.notification.rows;
    expect(bodies()).toEqual([
      'Novo acesso pelo Chrome no Windows, em 22/12, 09:00.',
      'Novo acesso pelo Chrome no Windows, em 22/12, 08:00.',
    ]);
    expect(rows[0].groupKey).toBe(rows[1].groupKey);
  });

  it('na equipe da plataforma, vai para o sino da plataforma', async () => {
    const { email } = t.person({ platformRole: 'ATTENDANT' });
    await known.login(email, PASSWORD);
    await other().login(email, PASSWORD);
    await t.settle();

    expect(t.prisma.notification.rows).toEqual([
      expect.objectContaining({
        clinicId: null,
        link: '/plataforma/meu-perfil',
      }),
    ]);
  });
});

describe('não fui eu', () => {
  /** Um acesso estranho na conta, com o link do e-mail. */
  async function strangeAccess() {
    const { email } = t.owner();
    await known.login(email, PASSWORD);
    const stranger = other();
    await stranger.login(email, PASSWORD);
    return { email, stranger, token: await lastToken() };
  }

  it('abrir o link mostra o acesso e não encerra nada', async () => {
    const { stranger, token } = await strangeAccess();

    expect((await preview(token)).body).toEqual({
      kind: 'device',
      requestedBy: null,
      oldEmail: null,
      newEmail: null,
      browser: 'Chrome',
      os: 'Windows 10/11',
      ip: '198.51.100.9',
      createdAt: '2026-12-22T12:00:00.000Z',
    });
    expect(outcome(await stranger.get('/auth/session'))).toBe('200');
    expect(JSON.stringify(t.prisma.session.rows)).not.toContain(token);
  });

  it('confirmar encerra tudo, bloqueia a senha e leva a criar outra', async () => {
    const { email, stranger, token } = await strangeAccess();

    const { body } = await confirm(token);

    for (const browser of [known, stranger]) {
      expect(outcome(await browser.get('/auth/session'))).toBe(
        '401 SESSION_ENDED',
      );
    }
    const locked = await known.login(email, PASSWORD);
    expect(outcome(locked)).toBe('403 PASSWORD_LOCKED');
    expect(locked.body.error?.message).toBe(
      'Esta senha foi bloqueada por segurança. Crie uma senha nova para entrar.',
    );
    // Quem erra a senha não fica sabendo do bloqueio.
    expect(outcome(await known.login(email, 'errada'))).toBe(
      '401 INVALID_CREDENTIALS',
    );
    expect(t.prisma.auditLog.rows.at(-1)).toMatchObject({
      action: 'access.not_recognized',
      details: { sessions: 2 },
    });

    const reset = await known.post('/auth/password/reset', {
      token: body.resetToken,
      newPassword: 'Outra-senha2',
    });
    expect(outcome(reset)).toBe('204');
    expect(outcome(await known.login(email, 'Outra-senha2'))).toBe('200');
  });

  it('vale uma vez, e confirmar um derruba os outros links da conta', async () => {
    const { email, token } = await strangeAccess();
    await new Browser(t.app, '192.0.2.4').login(email, PASSWORD);
    const second = await lastToken();
    expect(second).not.toBe(token);

    const results = await Promise.all([confirm(token), confirm(token)]);
    expect(results.map(outcome).sort()).toEqual([
      '200',
      '400 NOT_ME_LINK_INVALID',
    ]);
    expect(outcome(await preview(second))).toBe('400 NOT_ME_LINK_INVALID');
  });

  it('vence em 24 horas', async () => {
    const { token } = await strangeAccess();
    advance(24 * HOUR - 1);
    expect(outcome(await preview(token))).toBe('200');
    advance(1);
    expect(outcome(await preview(token))).toBe('400 NOT_ME_LINK_INVALID');
    expect(outcome(await confirm(token))).toBe('400 NOT_ME_LINK_INVALID');
  });

  it('quem estava no meio do 2FA também não entra', async () => {
    const { email, token } = await strangeAccess();
    const { id } = t.prisma.user.rows[0];
    t.prisma.userTwoFactor.put({ userId: id, enabledAt: new Date() });
    const { body } = await known.login(email, PASSWORD);
    await confirm(token);

    const res = await known.post('/auth/login/code', {
      ticket: body.ticket,
      code: '123456',
    });
    expect(outcome(res)).toBe('403 PASSWORD_LOCKED');
  });
});
