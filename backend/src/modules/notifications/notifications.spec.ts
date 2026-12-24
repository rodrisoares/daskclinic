import {
  advance,
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { Browser, outcome } from '../../test/auth/browser';
import { NotificationsService } from './notifications.service';
import type { BellView, NotificationPage } from './notification-types';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

let t: AuthApp;
let browser: Browser;
let userId: string;
let clinicId: string;
beforeEach(async () => {
  freezeClock();
  t = await createAuthApp();
  browser = new Browser(t.app);
  const user = t.owner();
  userId = user.id;
  clinicId = t.prisma.clinic.rows[0].id as string;
  await browser.login(user.email, PASSWORD);
});
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
});

/** Um aviso já no banco, há tantos minutos. */
const note = (title: string, minutesAgo = 1, more: object = {}) =>
  t.prisma.notification.put({
    userId,
    clinicId,
    kind: 'x',
    category: 'stock',
    title,
    body: 'texto',
    link: '/app/estoque',
    screen: 'Estoque',
    isFixed: false,
    groupKey: null,
    readAt: null,
    snoozedUntil: null,
    removedAt: null,
    createdAt: new Date(Date.now() - minutesAgo * MINUTE),
    ...more,
  }) as { id: string };
const bell = async () =>
  (await browser.get('/notifications/bell')).body as unknown as BellView;
const list = async (query = '') =>
  (await browser.get(`/notifications${query}`))
    .body as unknown as NotificationPage;
const titles = ({ items }: { items: { title: string }[] }) =>
  items.map(({ title }) => title);
const act = (action: string, payload: object = {}) =>
  browser.post(`/notifications/${action}`, payload);
const read = { readAt: new Date() };

describe('sino', () => {
  it('mostra os 20 mais recentes e conta todos os não lidos', async () => {
    for (let i = 1; i <= 23; i += 1) note(`aviso ${i}`, i);
    note('lido', 0, read);
    const view = await bell();
    expect(titles(view)).toHaveLength(20);
    expect(titles(view).slice(0, 2)).toEqual(['lido', 'aviso 1']);
    expect(view).toMatchObject({ unread: 23, nextReturnAt: null });
  });

  it('é só da pessoa e da clínica aberta, e conta as outras clínicas', async () => {
    const other = t.clinic('Outra').id;
    note('meu');
    note('de outra pessoa', 1, { userId: t.owner().id });
    note('de outra clínica', 1, { clinicId: other });
    note('de clínica sem vínculo', 1, { clinicId: t.clinic('Ex').id });
    expect(titles(await bell())).toEqual(['meu']);

    t.join(userId, other);
    expect(await bell()).toMatchObject({
      items: [],
      unreadByClinic: { [clinicId]: 1, [other]: 1 },
    });
    expect(outcome(await browser.get('/notifications'))).toBe(
      '403 CLINIC_REQUIRED',
    );
    await browser.post('/auth/clinic', { clinicId: other });
    expect(titles(await bell())).toEqual(['de outra clínica']);
  });

  it('a plataforma tem o sino dela', async () => {
    const staff = t.person({ platformRole: 'SUPER_ADMIN' });
    t.prisma.userTwoFactor.put({ userId: staff.id, enabledAt: new Date() });
    note('da clínica');
    note('da plataforma', 1, { userId: staff.id, clinicId: null });
    const service = t.app.get(NotificationsService, { strict: false });
    const view = await service.bell({
      user: { id: staff.id, platformRole: 'SUPER_ADMIN' },
      memberships: [],
      active: null,
    } as never);
    expect(titles(view)).toEqual(['da plataforma']);
  });
});

it('sem avisos para pôr no sino, não grava nada', async () => {
  await t.app.get(NotificationsService).send(userId, []);
  expect(t.prisma.notification.rows).toHaveLength(0);
});

describe('central', () => {
  it('separa as abas e conta cada uma, sem os filtros', async () => {
    note('novo');
    note('lido', 2, read);
    note('fixo lido', 3, { ...read, isFixed: true });
    note('adiado', 4, { snoozedUntil: new Date(Date.now() + DAY) });
    note('removido', 5, { removedAt: new Date() });

    const all = await list('?search=nada');
    expect(all).toMatchObject({
      items: [],
      total: 0,
      page: 1,
      tabs: { all: 3, unread: 1, read: 2, snoozed: 1 },
      clearable: 1,
    });
    expect(titles(await list())).toEqual(['novo', 'lido', 'fixo lido']);
    expect(titles(await list('?tab=unread'))).toEqual(['novo']);
    expect(titles(await list('?tab=read'))).toEqual(['lido', 'fixo lido']);
    expect(titles(await list('?tab=snoozed'))).toEqual(['adiado']);
  });

  it('filtra por texto sem acento, por tipo e por dia da clínica', async () => {
    note('Orçamento aceito', 0, { category: 'sales' });
    // 22/12, 00:30 e 21/12, 23:30, em Brasília.
    note('madrugada', 0, { createdAt: new Date('2026-12-22T03:30:00Z') });
    note('véspera', 0, { createdAt: new Date('2026-12-22T02:30:00Z') });

    expect(titles(await list('?search=%20ORCAMENTO%20'))).toEqual([
      'Orçamento aceito',
    ]);
    const sales = await list('?category=sales');
    expect(titles(sales)).toEqual(['Orçamento aceito']);
    expect(sales.categories).toEqual({ sales: 1, stock: 2 });
    expect(titles(await list('?to=2026-12-21'))).toEqual(['véspera']);
    expect(titles(await list('?from=2026-12-22'))).toHaveLength(2);
    // O campo de data manda o ano pela metade enquanto a pessoa digita.
    expect(titles(await list('?to=0002-12-31'))).toHaveLength(0);
    expect(titles(await list('?from=9999-12-31'))).toHaveLength(0);
    expect((await list('?category=money')).total).toBe(0);
  });

  it('pagina de 20 em 20, e uma página que sumiu vira a última', async () => {
    for (let i = 1; i <= 25; i += 1) note(`aviso ${i}`, i);
    const second = await list('?page=2');
    expect(second).toMatchObject({ page: 2, total: 25, pageSize: 20 });
    expect(titles(second)[0]).toBe('aviso 21');
    expect((await list('?page=9')).page).toBe(2);
  });

  it.each([
    '?tab=x',
    '?category=x',
    '?from=ontem',
    '?from=2026-02-30',
    '?to=2026-13-01',
    '?page=0',
    '?outra=1',
    '?search=a&search=b',
  ])('recusa %s', async (query) => {
    expect(outcome(await browser.get(`/notifications${query}`))).toBe(
      '400 VALIDATION_ERROR',
    );
  });
});

describe('ler', () => {
  it('marca, desmarca e desfaz', async () => {
    const { id } = note('a');
    const { body } = await act('read', { ids: [id], isRead: true });
    expect(body).toEqual({
      changed: 1,
      fixed: 0,
      undo: [{ ids: [id], isRead: false, snoozedUntil: null }],
    });
    expect((await bell()).unread).toBe(0);
    // Já lido: nada muda.
    expect((await act('read', { ids: [id], isRead: true })).body.changed).toBe(
      0,
    );

    const unread = await act('read', { ids: [id], isRead: false });
    expect(unread.body.changed).toBe(1);
    await act('read', { ids: [id], isRead: true });
    expect(outcome(await act('undo', { undo: body.undo }))).toBe('204');
    expect((await bell()).unread).toBe(1);
  });

  it('vários de uma vez desfazem juntos, cada um como estava', async () => {
    const [first, second, read] = [1, 2, 3].map((n) => note('a', n).id);
    await act('read', { ids: [read], isRead: true });
    const { body } = await act('read', {
      ids: [first, second, read],
      isRead: true,
    });
    expect(body.changed).toBe(2);
    const [group, ...others] = body.undo as { ids: string[] }[];
    expect(others).toEqual([]);
    expect([...group.ids].sort()).toEqual([first, second].sort());

    await act('undo', { undo: body.undo });
    expect((await list()).items.filter((item) => item.isRead)).toHaveLength(1);
  });

  it('o mesmo aviso em outra clínica acompanha, inclusive no desfazer', async () => {
    const other = t.clinic('Outra').id;
    const { id } = note('a', 1, { isFixed: true, groupKey: 'g' });
    note('a', 1, { isFixed: true, groupKey: 'g', clinicId: other });
    const readState = () =>
      t.prisma.notification.rows.map((row) => row.readAt !== null);

    const { body } = await act('read-all');
    expect(readState()).toEqual([true, true]);
    await act('undo', { undo: body.undo });
    expect(readState()).toEqual([false, false]);
    await act('read', { ids: [id], isRead: true });
    expect(readState()).toEqual([true, true]);
  });

  it('não mexe no aviso de outra pessoa', async () => {
    const { id } = note('a', 1, { userId: t.owner().id });
    for (const [action, more] of [
      ['read', { isRead: true }],
      ['remove', {}],
      ['snooze', { until: '2026-12-23T09:00' }],
    ] as const) {
      expect((await act(action, { ids: [id], ...more })).body.changed).toBe(0);
    }
    await act('undo', { undo: [{ ids: [id], isRead: true }] });
    expect(t.prisma.notification.rows[0].readAt).toBeNull();
  });
});

describe('adiar', () => {
  // Agora são 09:00 de 22/12 em Brasília.
  it('sai do sino e volta não lido, no topo, na hora marcada', async () => {
    const { id } = note('adiado', 60, read);
    note('outro', 1);
    await act('snooze', { ids: [id], until: '2026-12-22T10:00' });
    expect(await bell()).toMatchObject({
      items: [{ title: 'outro' }],
      nextReturnAt: '2026-12-22T13:00:00.000Z',
    });
    // Ler um adiado não vale: ele volta como não lido.
    await act('read', { ids: [id], isRead: true });

    advance(60 * MINUTE);
    await browser.post('/auth/refresh');
    const view = await bell();
    expect(titles(view)).toEqual(['adiado', 'outro']);
    expect(view).toMatchObject({ unread: 2, nextReturnAt: null });
    expect(view.items[0].snoozedUntil).toBeNull();
  });

  it('cancelar traz de volta agora, e desfazer adia de novo', async () => {
    const until = new Date(Date.now() + DAY);
    const { id } = note('a', 60, { snoozedUntil: until });
    const { body } = await act('cancel-snooze', { ids: [id] });
    expect(titles(await bell())).toEqual(['a']);
    await act('undo', { undo: body.undo });
    expect((await bell()).nextReturnAt).toBe(until.toISOString());
  });

  it.each([
    ['2026-12-22T09:05', '200'],
    ['2026-12-22T09:04', '400 VALIDATION_ERROR'],
    ['2027-03-22T09:00', '200'],
    ['2027-03-22T09:01', '400 VALIDATION_ERROR'],
    ['2027-02-30T09:00', '400 VALIDATION_ERROR'],
  ])('até %s: %s', async (until, expected) => {
    const { id } = note('a');
    expect(outcome(await act('snooze', { ids: [id], until }))).toBe(expected);
  });

  it('o desfazer também não passa de 90 dias', async () => {
    const { id } = note('a');
    const snoozedUntil = new Date(Date.now() + 91 * DAY).toISOString();
    expect(
      outcome(
        await act('undo', {
          undo: [{ ids: [id], isRead: false, snoozedUntil }],
        }),
      ),
    ).toBe('400 VALIDATION_ERROR');
  });
});

describe('remover', () => {
  it('os fixos ficam de fora, e desfazer traz de volta como estava', async () => {
    const loose = note('solto', 1, read);
    const fixed = note('fixo', 2, { isFixed: true });
    const ids = [loose.id, fixed.id];

    const { body } = await act('remove', { ids });
    expect(body).toMatchObject({ changed: 1, fixed: 1 });
    expect(titles(await list())).toEqual(['fixo']);
    expect(
      (await act('snooze', { ids, until: '2026-12-23T09:00' })).body,
    ).toMatchObject({ changed: 0, fixed: 1 });

    await act('undo', { undo: body.undo });
    expect((await list()).items.map((item) => item.isRead)).toEqual([
      true,
      false,
    ]);
  });

  it('limpar lidos deixa os não lidos, os fixos e os adiados', async () => {
    note('lido', 1, read);
    note('novo', 2);
    note('fixo', 3, { ...read, isFixed: true });
    note('adiado', 4, { snoozedUntil: new Date(Date.now() + DAY) });
    expect((await act('clear-read')).body).toMatchObject({
      changed: 1,
      fixed: 1,
    });
    expect((await list()).tabs).toEqual({
      all: 2,
      unread: 1,
      read: 1,
      snoozed: 1,
    });
  });
});
