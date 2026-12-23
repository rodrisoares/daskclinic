import {
  advance,
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { Browser, outcome } from '../../test/auth/browser';
import { TokenService } from './token.service';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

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
const session = () => browser.get('/auth/session');

describe('sessão', () => {
  it('sem login, ou com um token de outra chave, pede para entrar', async () => {
    expect(outcome(await session())).toBe('401 UNAUTHORIZED');

    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    const refresh = browser.jar.get('dc_refresh') ?? '';
    for (const token of ['lixo', refresh, `${browser.jar.get('dc_access')}x`]) {
      browser.jar.set('dc_access', token);
      expect(outcome(await session())).toBe('401 UNAUTHORIZED');
    }
  });

  it.each([
    ['a conta', () => (t.prisma.user.rows[0].isActive = false)],
    ['o vínculo', () => (t.prisma.clinicMember.rows[0].isActive = false)],
  ])('desativar %s derruba o acesso na hora', async (_name, disable) => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    expect(outcome(await session())).toBe('200');

    disable();

    expect(outcome(await session())).toBe('401 SESSION_ENDED');
    expect(outcome(await browser.post('/auth/refresh'))).toBe(
      '401 SESSION_ENDED',
    );
    expect([...browser.jar.keys()]).toEqual(['dc_device']);
  });

  it('sem "manter conectado", acaba com 12 horas sem uso', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);

    advance(11 * HOUR);
    expect(outcome(await browser.post('/auth/refresh'))).toBe('204');
    advance(11 * HOUR);
    expect(outcome(await browser.post('/auth/refresh'))).toBe('204');
    advance(12 * HOUR + 1);
    expect(outcome(await browser.post('/auth/refresh'))).toBe(
      '401 SESSION_ENDED',
    );
  });

  it.each([
    ['o que o front busca sozinho', { 'x-idle': '1' }],
    ['o tempo real', { accept: 'text/event-stream' }],
  ])('%s não conta como uso', async (_, headers) => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    const alone = (path: string, method: 'GET' | 'POST' = 'GET') =>
      browser.send(method, path, undefined, headers);

    advance(6 * HOUR);
    expect(outcome(await alone('/auth/refresh', 'POST'))).toBe('204');
    advance(MINUTE);
    expect(outcome(await alone('/auth/session'))).toBe('200');
    advance(6 * HOUR);
    expect(outcome(await browser.post('/auth/refresh'))).toBe(
      '401 SESSION_ENDED',
    );
  });

  it('com "manter conectado", acaba com 7 dias sem uso', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD, { rememberMe: true });

    advance(6 * 24 * HOUR);
    expect(outcome(await browser.post('/auth/refresh'))).toBe('204');
    advance(7 * 24 * HOUR + 1);
    expect(outcome(await browser.post('/auth/refresh'))).toBe(
      '401 SESSION_ENDED',
    );
  });

  it('o token de acesso vence em 15 minutos, e o de renovação dá outro', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    advance(15 * MINUTE);

    expect(outcome(await session())).toBe('401 UNAUTHORIZED');
    expect(outcome(await browser.post('/auth/refresh'))).toBe('204');
    expect(outcome(await session())).toBe('200');
  });

  it('o último uso é gravado no máximo uma vez por minuto', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    const [row] = t.prisma.session.rows;
    const start = row.lastActivityAt;

    advance(MINUTE - 1);
    await session();
    expect(row.lastActivityAt).toEqual(start);
    advance(1);
    await session();
    expect(row.lastActivityAt).toEqual(new Date());
  });
});

it('sem dizer o navegador, a sessão fica sem aparelho', async () => {
  const { email } = t.owner();
  await browser.send(
    'POST',
    '/auth/login',
    { email, password: PASSWORD },
    { 'user-agent': undefined },
  );
  const [row] = t.prisma.session.rows;
  // O `inject` manda um nome próprio quando não há cabeçalho.
  expect(row).toMatchObject({ browser: null, os: null });
});

describe('renovação', () => {
  it('de uma sessão que não existe mais, ou sem o cookie, pede para entrar', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    t.prisma.session.rows.length = 0;
    for (let i = 0; i < 2; i += 1) {
      expect(outcome(await browser.post('/auth/refresh'))).toBe(
        '401 SESSION_ENDED',
      );
    }
  });

  it('encerrada em outro aparelho no meio da renovação, pede para entrar', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    jest.spyOn(t.prisma.session, 'updateMany').mockImplementationOnce(() => {
      t.prisma.session.rows[0].revokedAt = new Date();
      return Promise.resolve({ count: 0 });
    });
    expect(outcome(await browser.post('/auth/refresh'))).toBe(
      '401 SESSION_ENDED',
    );
  });

  it('duas abas juntas: uma renova, e a outra só repete o pedido', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    const other = new Browser(t.app);
    browser.jar.forEach((value, name) => other.jar.set(name, value));

    await browser.post('/auth/refresh');
    advance(29_000);

    expect(outcome(await other.post('/auth/refresh'))).toBe(
      '409 REFRESH_ROTATED',
    );
    expect(outcome(await session())).toBe('200');
  });

  it('um token copiado, usado depois da troca, encerra todas as sessões', async () => {
    const { email } = t.owner();
    const phone = new Browser(t.app, '198.51.100.1');
    await phone.login(email, PASSWORD);
    await browser.login(email, PASSWORD);
    const thief = new Browser(t.app, '198.51.100.2');
    thief.jar.set('dc_refresh', browser.jar.get('dc_refresh') ?? '');

    await browser.post('/auth/refresh');
    advance(31_000);

    expect(outcome(await thief.post('/auth/refresh'))).toBe(
      '401 SESSION_ENDED',
    );
    expect(outcome(await session())).toBe('401 SESSION_ENDED');
    expect(outcome(await phone.get('/auth/session'))).toBe('401 SESSION_ENDED');
    expect(t.prisma.session.rows[0].revokedReason).toBe('token_reuse');
  });
});

describe('CSRF', () => {
  it('toda gravação leva o token da própria sessão', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    const mine = browser.csrf;
    const other = new Browser(t.app);
    await other.login(email, PASSWORD);

    for (const token of ['', 'x', other.csrf]) {
      browser.csrf = token;
      expect(outcome(await browser.del('/auth/sessions'))).toBe(
        '403 CSRF_INVALID',
      );
    }
    browser.csrf = mine;
    expect(outcome(await browser.del('/auth/sessions'))).toBe('200');
  });
});

describe('sair e encerrar', () => {
  it('sair encerra a sessão, mesmo com o acesso vencido', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    const copy = new Map(browser.jar);
    advance(20 * MINUTE);

    expect(outcome(await browser.post('/auth/logout'))).toBe('204');

    expect([...browser.jar.keys()]).toEqual(['dc_device']);
    expect(t.prisma.session.rows[0].revokedReason).toBe('logout');
    copy.forEach((value, name) => browser.jar.set(name, value));
    expect(outcome(await browser.post('/auth/refresh'))).toBe(
      '401 SESSION_ENDED',
    );
    expect(outcome(await browser.post('/auth/logout'))).toBe('204');
  });

  it('lista as próprias sessões, encerra uma e depois as outras', async () => {
    const { email } = t.owner();
    const stranger = t.owner();
    const [a, b, c, outsider] = [1, 2, 3, 4].map(
      (n) => new Browser(t.app, `198.51.100.${n}`),
    );
    for (const one of [a, b, c]) await one.login(email, PASSWORD);
    await outsider.login(stranger.email, PASSWORD);
    const list = async () =>
      (await a.get('/auth/sessions')).body as unknown as {
        id: string;
        current: boolean;
        ip: string;
      }[];

    const sessions = await list();
    expect(sessions).toHaveLength(3);
    expect(sessions.find(({ current }) => current)?.ip).toBe('198.51.100.1');

    const second = sessions.find(({ ip }) => ip === b.ip)?.id;
    expect(outcome(await a.del(`/auth/sessions/${second}`))).toBe('204');
    expect(outcome(await b.get('/auth/session'))).toBe('401 SESSION_ENDED');
    expect(outcome(await a.del(`/auth/sessions/${second}`))).toBe(
      '404 NOT_FOUND',
    );
    const foreign = String(t.prisma.session.rows[3].id);
    expect(outcome(await a.del(`/auth/sessions/${foreign}`))).toBe(
      '404 NOT_FOUND',
    );

    expect((await a.del('/auth/sessions')).body).toEqual({ ended: 1 });
    expect(await list()).toHaveLength(1);
    expect(outcome(await outsider.get('/auth/session'))).toBe('200');

    const [{ id }] = await list();
    await a.del(`/auth/sessions/${id}`);
    expect([...a.jar.keys()]).toEqual(['dc_device']);
  });
});

describe('clínica', () => {
  it('com várias, a pessoa escolhe e troca sem sair', async () => {
    const user = t.person();
    const [a, b, other] = ['A', 'B', 'De outra pessoa'].map(t.clinic);
    t.join(user.id, a.id, 'OWNER');
    t.join(user.id, b.id, 'PROFESSIONAL');

    const { body } = await browser.login(user.email, PASSWORD);
    expect(body.session).toMatchObject({
      pending: 'CHOOSE_CLINIC',
      activeClinicId: null,
      permissions: null,
    });
    expect(body.session?.clinics.map(({ name }) => name)).toEqual(['A', 'B']);

    const choose = (clinicId: string) =>
      browser.post('/auth/clinic', { clinicId });
    expect(outcome(await choose(other.id))).toBe('403 FORBIDDEN');
    const first = await choose(a.id);
    expect(first.body).toMatchObject({ pending: null, activeClinicId: a.id });
    const second = await choose(b.id);
    expect(second.body.permissions).toMatchObject({ 'agenda.view': 'OWN' });
    expect((await session()).body.activeClinicId).toBe(b.id);

    const entries = () =>
      t.prisma.auditLog.rows.filter((row) => row.action === 'access.signed_in')
        .length;
    const before = entries();
    expect(outcome(await choose(b.id))).toBe('200');
    jest
      .spyOn(t.prisma.session, 'updateMany')
      .mockResolvedValueOnce({ count: 0 });
    expect(outcome(await choose(a.id))).toBe('200');
    expect(entries()).toBe(before);
  });

  it('perdeu o vínculo com a clínica em uso: escolhe outra', async () => {
    const user = t.person();
    const clinics = ['A', 'B', 'C'].map(t.clinic);
    const members = clinics.map(({ id }) => t.join(user.id, id));
    await browser.login(user.email, PASSWORD);
    await browser.post('/auth/clinic', { clinicId: clinics[0].id });

    members[0].isActive = false;
    expect((await session()).body.pending).toBe('CHOOSE_CLINIC');
    // Sobrou uma só: vale ela.
    members[1].isActive = false;
    expect((await session()).body.activeClinicId).toBe(clinics[2].id);
  });
});

it('trocar a chave não derruba as sessões, com a anterior guardada', async () => {
  const { email } = t.owner();
  await browser.login(email, PASSWORD);
  const { jar, csrf } = browser;
  await t.app.close();

  t = await createAuthApp({
    JWT_SECRET: 'chave-nova-com-mais-de-trinta-e-dois-caracteres',
    JWT_SECRET_PREVIOUS: process.env.JWT_SECRET ?? '',
  });
  const tokens = t.app.get(TokenService, { strict: false });
  const token = jar.get('dc_access');
  const claims = tokens.verify('access', token);
  expect(claims?.sessionId).toEqual(expect.any(String));
  expect(tokens.isCsrfTokenValid(claims?.sessionId ?? '', csrf)).toBe(true);
  await t.app.close();

  t = await createAuthApp({
    JWT_SECRET: 'chave-nova-com-mais-de-trinta-e-dois-caracteres',
  });
  expect(
    t.app.get(TokenService, { strict: false }).verify('access', token),
  ).toBeNull();
});
