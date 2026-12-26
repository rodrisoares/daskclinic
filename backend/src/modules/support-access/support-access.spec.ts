import {
  advance,
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { type Answer, Browser, outcome } from '../../test/auth/browser';
import type { SessionView } from '../auth/session-view';
import { totpCodeAt } from '../auth/two-factor/totp';
import { lastView, SupportAccessStore } from './support-access.store';

const MINUTE = 60_000;
const REASON = 'agenda vazia';

let t: AuthApp;
let ips = 0;
let clinic: { id: string; name: string };
let plan: Record<string, unknown>;
let ana: { id: string };
let holder: Record<string, unknown>;
let fe: { id: string };
let reception: Record<string, unknown>;
let staff: { id: string; email: string };
let secret: string;
let julia: Browser;

const enter = async (
  role: 'SUPER_ADMIN' | 'ATTENDANT',
  name = 'Júlia Ramos',
) => {
  const person = Object.assign(t.person({ platformRole: role }), { name });
  const row = t.prisma.user.rows.find(({ id }) => id === person.id);
  Object.assign(row as object, { name });
  ips += 1;
  const browser = new Browser(t.app, `198.51.100.${ips}`);
  await browser.login(person.email, PASSWORD);
  const { body } = await browser.post('/auth/two-factor/setup', {});
  await browser.post('/auth/two-factor/enable', {
    code: totpCodeAt(body.secret as string, Date.now()),
  });
  return { person, browser, secret: body.secret as string };
};
const start = (body: object = {}, from = julia) =>
  from.post(`/platform/clinics/${clinic.id}/support-access`, {
    ...{ memberId: holder.id, reason: REASON, password: PASSWORD },
    ...body,
  });
const act = (path: string, body?: object) =>
  julia.post(`/support-access/${path}`, body);
const unlock = () => act('unlock', { password: PASSWORD });
const session = async (from = julia) =>
  (await from.get('/auth/session')).body as unknown as SessionView;
const view = ({ body }: Answer) => body as unknown as SessionView;
/** "para: título" de cada aviso, e limpa. */
const bell = () => {
  const { rows } = t.prisma.notification;
  return rows.splice(0).map(({ userId, title }) => {
    const who = t.prisma.user.rows.find(({ id }) => id === userId);
    return `${String(who?.name)}: ${String(title).split(' ').at(-1)}`;
  });
};
const access = () => t.prisma.supportAccess.rows.at(-1);

beforeEach(async () => {
  freezeClock();
  ips = 0;
  t = await createAuthApp();
  clinic = t.clinic('Clínica Modelo');
  const { id } = t.prisma.priceTable.put({
    ...{ number: 1, baseMonthlyCents: 7990, seatMonthlyCents: 2290 },
    ...{ semiannualDiscountPct: 10, annualDiscountPct: 25 },
  });
  plan = t.prisma.subscription.put({
    ...{ clinicId: clinic.id, status: 'ACTIVE', cycle: 'MONTHLY', seats: 3 },
    ...{ priceTableId: id, trialEndsAt: null, pastDueSince: null },
  });
  ana = t.person({ email: 'ana@exemplo.com' });
  holder = t.join(ana.id, clinic.id);
  fe = t.person({ email: 'fe@exemplo.com' });
  Object.assign(t.prisma.user.rows.at(-1) as object, { name: 'Fê Lopes' });
  reception = t.join(fe.id, clinic.id, 'RECEPTION');
  const entered = await enter('ATTENDANT');
  ({ person: staff, browser: julia, secret } = entered);
  await t.settle();
  t.prisma.notification.rows.length = 0;
}, 20_000);
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
});

describe('entrar', () => {
  it('a sessão passa a ser a da pessoa vista, só com a clínica dela', async () => {
    t.join(ana.id, t.clinic('Outra').id);
    const res = await start();
    expect(outcome(res)).toBe('200');
    expect(view(res)).toMatchObject({
      user: { id: ana.id, platformRole: null },
      ...{ activeClinicId: clinic.id, pending: null },
      clinics: [{ id: clinic.id, isHolder: true }],
      support: {
        ...{ staffName: 'Júlia Ramos', staffRole: 'ATTENDANT' },
        ...{ reason: REASON, secondsLeft: 900, renewSecondsLeft: 1200 },
        ...{ unlockedSecondsLeft: 0, canUnlock: true, usedSeconds: 0 },
      },
    });
    expect(outcome(await julia.get('/team'))).toBe('200');
    expect(outcome(await julia.get('/platform/clinics'))).toBe('403 FORBIDDEN');
    // A pessoa vista não foi vista usando o sistema.
    expect(holder.lastAccessAt).toBeUndefined();
  });

  it('avisa os donos e a pessoa vista, uma vez cada, e registra dos dois lados', async () => {
    await start({ memberId: reception.id });
    expect(bell()).toEqual(['Ana Lima: iniciado', 'Fê Lopes: iniciado']);
    await act('end');
    bell();
    await start();
    expect(bell()).toEqual(['Ana Lima: iniciado']);
    expect(
      t.prisma.auditLog.rows.find(({ action }) => action === 'support.started'),
    ).toMatchObject({
      ...{ actorKind: 'SUPPORT', actorUserId: staff.id },
      ...{ viewedAsUserId: fe.id, clinicId: clinic.id, category: 'support' },
    });
    expect(
      t.prisma.platformAuditLog.rows.find(
        ({ action }) => action === 'support.started',
      ),
    ).toMatchObject({
      ...{ actorUserId: staff.id, clinicId: clinic.id, reason: REASON },
    });
  });

  it('confirma com a senha ou com o código, e pede o motivo', async () => {
    const code = totpCodeAt(secret, Date.now() + 30_000);
    expect(outcome(await start({ password: 'errada' }))).toBe(
      '400 INVALID_PASSWORD',
    );
    expect(outcome(await start({ password: undefined, code: '000000' }))).toBe(
      '400 TWO_FACTOR_CODE_INVALID',
    );
    for (const wrong of [
      { reason: '   ' },
      { reason: 'x'.repeat(501) },
      { reason: 123 },
      { password: undefined },
      { memberId: 'x' },
    ]) {
      expect(outcome(await start(wrong))).toBe('400 VALIDATION_ERROR');
    }
    expect(t.prisma.supportAccess.rows).toHaveLength(0);
    advance(30_000);
    expect(outcome(await start({ password: undefined, code }))).toBe('200');
  });

  it('não vê como quem está desativado, é da plataforma ou é de outra clínica', async () => {
    const other = t.clinic('Outra');
    const away = t.join(t.person().id, other.id);
    const team = t.join(t.person({ platformRole: 'ATTENDANT' }).id, clinic.id);
    reception.isActive = false;
    for (const { id } of [away, team, reception]) {
      expect(outcome(await start({ memberId: id }))).toBe('409 CONFLICT');
    }
  });

  it('pula o que falta à pessoa e entra até na clínica bloqueada, só vendo', async () => {
    const row = t.prisma.user.rows.find(({ id }) => id === ana.id);
    Object.assign(row as object, { mustChangePassword: true });
    Object.assign(
      t.prisma.clinic.rows.find(({ id }) => id === clinic.id) as object,
      { blockedAt: new Date() },
    );
    expect(view(await start())).toMatchObject({
      pending: null,
      support: { canUnlock: false },
    });
    expect(outcome(await julia.get('/team'))).toBe('200');
    expect(outcome(await unlock())).toBe('403 CLINIC_READ_ONLY');
    // Bloqueada no meio, com as alterações já liberadas.
    Object.assign(access() as object, {
      writeUnlockedUntil: new Date(Date.now() + MINUTE),
    });
    const path = `/team/members/${String(reception.id)}/deactivate`;
    expect(outcome(await julia.post(path))).toBe('403 CLINIC_READ_ONLY');
  });

  it('um acesso por pessoa: avisa do outro e o encerra se ela pedir', async () => {
    await start();
    const elsewhere = new Browser(t.app, '198.51.100.99');
    advance(30_000);
    const { body } = await elsewhere.login(staff.email, PASSWORD);
    await elsewhere.post('/auth/login/code', {
      ...{ ticket: body.ticket, code: totpCodeAt(secret, Date.now()) },
    });
    bell();
    const res = await start({}, elsewhere);
    expect(outcome(res)).toBe('409 SUPPORT_ALREADY_OPEN');
    expect(res.body.error?.details).toEqual({
      ...{ clinicName: 'Clínica Modelo', viewedAsName: 'Ana Lima' },
    });
    expect(outcome(await start({ endOther: true }, elsewhere))).toBe('200');
    expect(bell()).toEqual(['Ana Lima: encerrado', 'Ana Lima: iniciado']);
    // O primeiro aparelho fica sabendo.
    expect(outcome(await julia.get('/team'))).toBe('403 SUPPORT_ENDED');
    expect((await session()).supportEnded).toMatchObject({
      because: 'REPLACED',
    });
  });

  it('quem passou do prazo não segura um acesso novo', async () => {
    await start();
    Object.assign(t.prisma.session.rows.at(-1) as object, {
      supportAccessId: null,
    });
    advance(21 * MINUTE);
    const { browser } = { browser: julia };
    await browser.post('/auth/refresh');
    await session();
    expect(outcome(await start())).toBe('200');
    expect(t.prisma.supportAccess.rows[0].endedReason).toBe('EXPIRED');
  });
});

describe('dentro do acesso', () => {
  beforeEach(async () => {
    await start();
    bell();
  });

  it('não grava nada até liberar, e volta para só leitura depois de 5 minutos', async () => {
    const path = `/team/members/${String(reception.id)}/deactivate`;
    expect(outcome(await julia.post(path))).toBe('403 SUPPORT_READ_ONLY');
    expect(outcome(await act('unlock', { password: 'errada' }))).toBe(
      '400 INVALID_PASSWORD',
    );
    expect(view(await unlock()).support?.unlockedSecondsLeft).toBe(300);
    expect(outcome(await julia.post(path))).toBe('200');
    expect(t.prisma.auditLog.rows.at(-1)).toMatchObject({
      ...{ action: 'team.member_deactivated', actorKind: 'SUPPORT' },
      ...{ actorUserId: staff.id, viewedAsUserId: ana.id },
    });
    expect(t.prisma.platformAuditLog.rows.at(-1)).toMatchObject({
      ...{ action: 'team.member_deactivated', actorUserId: staff.id },
      ...{ clinicId: clinic.id },
    });
    advance(5 * MINUTE);
    const back = `/team/members/${String(reception.id)}/reactivate`;
    expect(outcome(await julia.post(back))).toBe('403 SUPPORT_READ_ONLY');
    await unlock();
    expect(view(await act('lock')).support?.unlockedSecondsLeft).toBe(0);
    expect(outcome(await julia.post(back))).toBe('403 SUPPORT_READ_ONLY');
  });

  it('a conta, a titularidade, as vagas e as senhas ficam fechadas', async () => {
    await unlock();
    const member = `/team/members/${String(reception.id)}`;
    const id = String(reception.id);
    const closed = [
      await julia.patch('/account/profile', { name: 'X' }),
      await julia.patch('/account/preferences', { theme: 'DARK' }),
      await julia.post('/auth/password/change', {}),
      await julia.post('/auth/two-factor/setup', {}),
      await julia.del('/auth/sessions'),
      await julia.post('/auth/clinic', { clinicId: clinic.id }),
      await julia.post('/notifications/read-all'),
      await julia.post('/legal/acceptances', {}),
      await julia.post('/ownership/requests', {}),
      await julia.post(`/ownership/requests/${id}/accept`, {}),
      await julia.post('/subscription/seats', {}),
      await julia.post('/subscription/trial-notice', {}),
      await julia.post('/team/seats', {}),
      await julia.post('/team/attendance', {}),
      await julia.post('/team/members', {}),
      await julia.post(`${member}/temp-password`, {}),
      await julia.post(`${member}/two-factor/disable`, {}),
      await julia.post('/team/two-factor-requirement', {}),
      await julia.del(`${member}/email-change`),
      await julia.patch(member, {
        ...{ password: PASSWORD, name: 'Fê', email: 'nova@exemplo.com' },
      }),
    ].map(outcome);
    expect(new Set(closed)).toEqual(new Set(['403 SUPPORT_CLOSED']));
  });

  it('corrige o nome de alguém com a senha de quem está no suporte', async () => {
    // A mesma conta em outra clínica, que não tem nada com o acesso.
    const other = t.clinic('Outra');
    t.join(fe.id, other.id, 'RECEPTION');
    await unlock();
    const res = await julia.patch(`/team/members/${String(reception.id)}`, {
      ...{ password: PASSWORD, name: 'Fernanda', email: 'fe@exemplo.com' },
    });
    expect(outcome(res)).toBe('200');
    const rows = t.prisma.auditLog.rows.filter(
      ({ action }) => action === 'team.member_updated',
    );
    expect(rows).toHaveLength(2);
    expect(rows.find(({ clinicId }) => clinicId === other.id)).toMatchObject({
      ...{ actorKind: 'SYSTEM', actorUserId: null },
    });
    expect(
      t.prisma.platformAuditLog.rows.filter(
        ({ action }) => action === 'team.member_updated',
      ),
    ).toHaveLength(1);
  });

  it('o atendente não vê valores, e o super admin vê', async () => {
    t.prisma.notification.put({
      ...{ userId: ana.id, clinicId: clinic.id, category: 'subscription' },
      ...{ title: 'Preço', body: 'De R$ 79,90 para R$ 1.089,90.' },
      ...{ removedAt: null, readAt: null, snoozedUntil: null },
    });
    const read = async (from: Browser) => {
      const { body } = await from.get('/subscription');
      const team = (await from.get('/team')).body.seats as object;
      const { plan: owned } = (await from.get('/ownership')).body;
      const { items } = (await from.get('/notifications/bell')).body;
      return [
        ...[body.baseCents, body.seatCents, team, owned],
        (items as { body: string }[]).at(-1)?.body,
      ];
    };
    expect(await read(julia)).toEqual([
      ...[null, null],
      expect.objectContaining({ monthlyCents: null, nextMonthlyCents: null }),
      { monthlyCents: null, cycle: 'MONTHLY' },
      'De R$ ••• para R$ •••.',
    ]);
    const { browser: bruno } = await enter('SUPER_ADMIN', 'Bruno');
    await start({}, bruno);
    expect((await read(bruno)).slice(0, 2)).toEqual([7990, 2290]);
  });

  it('o passo a passo inicial: o suporte lê sem os valores, e nunca grava', async () => {
    await start();
    expect((await julia.get('/onboarding')).body).toMatchObject({
      seats: { total: 3, monthlyCents: null, seatMonthlyCents: null },
    });
    await unlock();
    expect(
      outcome(await julia.send('PUT', '/onboarding/type', { type: 'BODY' })),
    ).toMatch(/^403/);
  });

  it('troca a pessoa vista: volta para só leitura e avisa cada um', async () => {
    await unlock();
    const people = (await julia.get('/support-access/people'))
      .body as unknown as { id: string; isViewed: boolean }[];
    expect(people.map(({ isViewed }) => isViewed)).toEqual([true, false]);
    advance(3 * MINUTE);
    const old = julia.csrf;
    const res = await act('switch', { memberId: reception.id });
    expect(view(res)).toMatchObject({
      user: { id: fe.id },
      support: { secondsLeft: 720, unlockedSecondsLeft: 0 },
    });
    expect(bell()).toEqual([
      ...['Ana Lima: iniciado', 'Fê Lopes: iniciado', 'Ana Lima: encerrado'],
    ]);
    // Uma aba que ficou na pessoa de antes não grava como a de agora.
    const fresh = julia.csrf;
    julia.csrf = old;
    expect(outcome(await act('lock'))).toBe('403 CSRF_INVALID');
    julia.csrf = fresh;
    expect(outcome(await act('switch', { memberId: reception.id }))).toBe(
      '200',
    );
    expect(bell()).toEqual([]);
    await act('end');
    expect(bell()).toEqual(['Ana Lima: encerrado', 'Fê Lopes: encerrado']);
  });

  it('o tempo acaba, a renovação espera 5 minutos e volta a ser só leitura', async () => {
    advance(14 * MINUTE);
    // Liberar no fim não passa do fim.
    await julia.post('/auth/refresh');
    await session();
    expect(view(await unlock()).support?.unlockedSecondsLeft).toBe(60);
    // Antes do fim, renovar não muda nada.
    expect(view(await act('renew')).support?.secondsLeft).toBe(60);
    advance(MINUTE);
    expect(outcome(await julia.get('/team'))).toBe('403 SUPPORT_TIME_UP');
    expect(await session()).toMatchObject({
      pending: 'SUPPORT_TIME_UP',
      support: { secondsLeft: 0, renewSecondsLeft: 300 },
    });
    expect(outcome(await unlock())).toBe('403 SUPPORT_TIME_UP');
    advance(4 * MINUTE);
    expect(view(await act('renew'))).toMatchObject({
      pending: null,
      support: { secondsLeft: 900, unlockedSecondsLeft: 0 },
    });
    expect(bell()).toEqual([]);
  });

  it('sem renovar, termina, avisa e devolve a sessão de quem entrou', async () => {
    advance(20 * MINUTE);
    await julia.post('/auth/refresh');
    expect(outcome(await julia.get('/team'))).toBe('403 SUPPORT_ENDED');
    const { body } = t.prisma.notification.rows[0];
    expect(body).toContain('Durou 15 min, só leitura.');
    expect(await session()).toMatchObject({
      user: { id: staff.id, platformRole: 'ATTENDANT' },
      ...{ pending: 'SUPPORT_ENDED', support: null },
      supportEnded: { clinicId: clinic.id, because: 'EXPIRED' },
    });
    expect(view(await act('end'))).toMatchObject({
      ...{ pending: null, supportEnded: null },
    });
    expect(outcome(await julia.get('/platform/clinics'))).toBe('200');
    // Encerrar de novo já é outra coisa: não há acesso nenhum.
    expect(outcome(await act('end'))).toBe('403 FORBIDDEN');
    expect(bell()).toHaveLength(1);
  });

  it('a pessoa vista desativada termina o acesso na hora', async () => {
    holder.isActive = false;
    expect(outcome(await julia.get('/team'))).toBe('403 SUPPORT_ENDED');
    expect((await session()).supportEnded).toMatchObject({
      ...{ because: 'MEMBER_GONE', viewedAsName: 'Ana Lima' },
    });
  });

  it('quem passa a ser da equipe da plataforma deixa de ser visto', async () => {
    const row = t.prisma.user.rows.find(({ id }) => id === ana.id);
    Object.assign(row as object, { platformRole: 'ATTENDANT' });
    expect(outcome(await julia.get('/team'))).toBe('403 SUPPORT_ENDED');
    expect(access()).toMatchObject({ endedReason: 'MEMBER_GONE' });
  });

  it('um acesso que sumiu do banco devolve a sessão de quem entrou', async () => {
    t.prisma.supportAccess.rows.length = 0;
    const { support, user } = await session();
    expect(support ?? null).toBeNull();
    expect(user.id).toBe(staff.id);
  });

  it('desativar quem está sendo visto termina o acesso já, sem esperar um pedido', async () => {
    await act('switch', { memberId: reception.id });
    bell();
    const owner = new Browser(t.app, '198.51.100.90');
    await owner.login('ana@exemplo.com', PASSWORD);
    const res = await owner.post(
      `/team/members/${String(reception.id)}/deactivate`,
    );
    expect(outcome(res)).toBe('200');
    await t.settle();
    expect(access()).toMatchObject({ endedReason: 'MEMBER_GONE' });
    expect(bell()).toContain('Fê Lopes: encerrado');
  });

  it('cinco senhas erradas encerram a sessão de quem está no suporte', async () => {
    const tries: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      tries.push(outcome(await act('unlock', { password: 'errada' })));
    }
    expect(tries.at(-1)).toBe('401 SESSION_ENDED');
    await t.settle();
    expect(t.sent.map(({ to }) => to)).toContain(staff.email);
    // Ninguém mais o usa: a varredura o termina e avisa.
    const store = t.app.get(SupportAccessStore);
    bell();
    expect(await store.sweep(new Date())).toBe(1);
    expect(access()).toMatchObject({ endedReason: 'SESSION_ENDED' });
    expect(bell()).toEqual(['Ana Lima: encerrado']);
    expect(await store.sweep(new Date())).toBe(0);
  });

  it('em somente leitura, nem liberar', async () => {
    plan.status = 'CANCELED';
    expect(outcome(await unlock())).toBe('403 CLINIC_READ_ONLY');
  });

  it('abrir a página de novo não mexe na sessão da pessoa vista', async () => {
    const res = await julia.get('/auth/session?opening=true');
    expect(view(res).support).not.toBeNull();
  });
});

it('a clínica liberada no meio da leitura aparece aberta no pedido seguinte', async () => {
  const row = t.prisma.clinic.rows.find(({ id }) => id === clinic.id) as {
    blockedAt?: Date | null;
  };
  row.blockedAt = new Date();
  const owner = new Browser(t.app, '198.51.100.91');
  await owner.login('ana@exemplo.com', PASSWORD);
  jest
    .spyOn(t.prisma.clinic, 'findUniqueOrThrow')
    .mockImplementationOnce(() => {
      row.blockedAt = null;
      return Promise.resolve({ blockedAt: null, members: [] } as never);
    });
  expect((await session(owner)).blocked).toBeNull();
  expect((await session(owner)).pending).toBeNull();
});

describe('duas abas ao mesmo tempo', () => {
  beforeEach(async () => {
    await start();
    bell();
  });

  it('quem chega depois não troca, não termina e não avisa de novo', async () => {
    const store = t.app.get(SupportAccessStore);
    const seen = await store.findOpen(staff.id);
    const member = await store.member(clinic.id, { id: String(reception.id) });
    if (!seen || !member) throw new Error('Faltou o acesso do teste.');
    const client = { ip: '', userAgent: '' };
    expect(await store.switchTo(seen, member, client as never)).toBe(true);
    expect(await store.switchTo(seen, member, client as never)).toBe(false);
    expect(await store.finish(seen, 'MANUAL')).toBe(true);
    bell();
    expect(await store.finish(seen, 'MANUAL')).toBe(false);
    expect(
      await store.update(seen, {}, {}, 'support.locked', client as never),
    ).toBe(false);
    expect(bell()).toEqual([]);
  });

  it('a mudança perdida vira um aviso para conferir', async () => {
    const store = t.app.get(SupportAccessStore);
    jest.spyOn(store, 'switchTo').mockResolvedValue(false);
    jest.spyOn(store, 'update').mockResolvedValue(false);
    expect(outcome(await act('switch', { memberId: reception.id }))).toBe(
      '409 CONFLICT',
    );
    expect(outcome(await unlock())).toBe('409 CONFLICT');
  });

  it('o acesso que terminou no meio do pedido vira um aviso para conferir', async () => {
    const store = t.app.get(SupportAccessStore);
    const open = await store.find(String(access()?.id));
    jest
      .spyOn(store, 'find')
      .mockResolvedValueOnce(open)
      .mockResolvedValue(null);
    expect(outcome(await act('lock'))).toBe('409 CONFLICT');
  });

  it('trocar para a mesma pessoa e renovar antes da hora não mudam nada', async () => {
    await unlock();
    expect(view(await act('switch', { memberId: holder.id }))).toMatchObject({
      support: { unlockedSecondsLeft: 300, wasUnlocked: true },
    });
    expect(view(await act('renew'))).toMatchObject({
      support: { unlockedSecondsLeft: 300, secondsLeft: 900 },
    });
    expect(view(await act('lock'))).toMatchObject({
      support: { unlockedSecondsLeft: 0, wasUnlocked: true },
    });
    expect(bell()).toEqual([]);
  });
});

describe('quem vê os acessos', () => {
  it('os em andamento e o histórico da clínica', async () => {
    const { browser: bruno, person } = await enter('SUPER_ADMIN', 'Bruno');
    await start();
    await unlock();
    const ongoing = async (from = bruno) =>
      (await from.get('/platform/support-access')).body;
    expect(await ongoing()).toMatchObject([
      {
        ...{ staffName: 'Júlia Ramos', isMine: false, isUnlocked: true },
        ...{ clinicName: 'Clínica Modelo', secondsLeft: 900 },
        viewed: { name: 'Ana Lima', isHolder: true },
      },
    ]);
    const path = `/platform/clinics/${clinic.id}/support-access`;
    const history = async (query = '') => (await bruno.get(path + query)).body;
    expect(await history()).toMatchObject({
      total: 1,
      items: [{ minutes: null, wasUnlocked: true, reason: REASON }],
    });
    advance(20 * MINUTE);
    await bruno.post('/auth/refresh');
    expect(await ongoing()).toEqual([]);
    // Ainda sem a varredura, o prazo já vale.
    expect(await history('?limit=1')).toMatchObject({
      items: [{ minutes: 15 }],
    });
    expect(person.id).not.toBe(staff.id);
  });

  it('quem não é da plataforma não entra, nem usa os controles', async () => {
    const owner = new Browser(t.app, '198.51.100.98');
    await owner.login('ana@exemplo.com', PASSWORD);
    expect(outcome(await start({}, owner))).toBe('403 FORBIDDEN');
    expect(outcome(await owner.post('/support-access/end'))).toBe(
      '403 FORBIDDEN',
    );
    expect(outcome(await act('renew'))).toBe('403 FORBIDDEN');
  });
});

it('um acesso sem ninguém visto é um erro, e não uma tela vazia', () => {
  expect(() => lastView({ views: [] } as never)).toThrow('sem a pessoa vista');
});
