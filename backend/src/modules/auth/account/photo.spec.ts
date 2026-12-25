import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../../test/auth/auth-app';
import { Browser, outcome } from '../../../test/auth/browser';
import { exif, jpeg, png } from '../../../test/images';
import { uploadsRoot } from '../../storage/uploads-root';

let t: AuthApp;
let ana: Browser;
let userId: string;
beforeEach(async () => {
  freezeClock();
  t = await createAuthApp();
  const user = t.owner();
  userId = user.id;
  ana = new Browser(t.app);
  await ana.login(user.email, PASSWORD);
}, 20_000);
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
  await rm(join(uploadsRoot(), 'users', userId), {
    recursive: true,
    force: true,
  });
});

const photo = (query = '') => ana.get(`/people/${userId}/photo${query}`);
const version = ({ body }: { body: Record<string, unknown> }) =>
  (body.user as { photoVersion: string | null }).photoVersion;
const actions = () =>
  t.prisma.auditLog.rows
    .map(({ action }) => String(action))
    .filter((action) => action.startsWith('account.photo'));

it('guarda a foto sem os metadados e a mostra', async () => {
  const saved = await ana.upload('/account/photo', jpeg(exif(1)), 'image/jpeg');
  expect(outcome(saved)).toBe('200');
  const v = version(saved);
  const shown = await photo(`?v=${v}`);
  expect(shown.bytes).toEqual(jpeg());
  expect(shown.headers).toMatchObject({
    'content-type': 'image/jpeg',
    'cache-control': 'private, max-age=86400, immutable',
    'x-content-type-options': 'nosniff',
    'cross-origin-resource-policy': 'same-site',
  });
  // Sem a versão certa, o navegador confere de novo.
  expect((await photo('?v=outra')).headers['cache-control']).toBe(
    'private, no-cache',
  );
  expect(actions()).toEqual(['account.photo_updated']);
});

it('trocar apaga a antiga do disco, e tirar apaga a última', async () => {
  const path = (v: string | null) =>
    join(uploadsRoot(), 'users', userId, `${v}.png`);
  const first = version(await ana.upload('/account/photo', png()));
  const second = version(await ana.upload('/account/photo', png(99)));
  expect([existsSync(path(first)), existsSync(path(second))]).toEqual([
    ...[false, true],
  ]);
  expect(version(await ana.del('/account/photo'))).toBeNull();
  expect(existsSync(path(second))).toBe(false);
  expect(outcome(await photo())).toBe('404 NOT_FOUND');
  // Tirar de novo não faz nada, nem na auditoria.
  expect(outcome(await ana.del('/account/photo'))).toBe('200');
  expect(actions()).toEqual([
    ...['account.photo_updated', 'account.photo_updated'],
    'account.photo_removed',
  ]);
});

it('recusa a grande, a de outro formato e a de outra rota', async () => {
  const MB = 1024 * 1024;
  const send = async (bytes: Buffer, type?: string) =>
    outcome(await ana.upload('/account/photo', bytes, type));
  expect(await send(png(MB))).toBe('200');
  expect(await send(png(MB + 1))).toBe('413 FILE_TOO_LARGE');
  // Acima do que o servidor guarda, a resposta é a mesma.
  expect(await send(png(3 * MB))).toBe('413 FILE_TOO_LARGE');
  expect(await send(Buffer.from('GIF89a'))).toBe('400 FILE_TYPE_INVALID');
  expect(await send(Buffer.from('{}'), 'application/json')).toBe(
    '400 FILE_TYPE_INVALID',
  );
  const post = await ana.send('POST', '/auth/login', png(), {
    'content-type': 'image/png',
  });
  expect(post.status).toBe(415);
});

it('quem não existe não tem foto, e sem entrar não se vê nenhuma', async () => {
  expect(outcome(await ana.get(`/people/${randomUUID()}/photo`))).toBe(
    '404 NOT_FOUND',
  );
  expect((await ana.get('/people/abc/photo')).status).toBe(400);
  const stranger = new Browser(t.app, '203.0.113.99');
  expect((await stranger.get(`/people/${userId}/photo`)).status).toBe(401);
});

it('a lista da equipe traz a conta e a versão', async () => {
  t.prisma.priceTable.put({
    ...{ id: 'precos', baseMonthlyCents: 7990, seatMonthlyCents: 2290 },
    ...{ semiannualDiscountPct: 10, annualDiscountPct: 25 },
  });
  t.prisma.subscription.put({
    priceTableId: 'precos',
    ...{ clinicId: t.prisma.clinic.rows[0].id, status: 'ACTIVE', seats: 1 },
    ...{ cycle: 'MONTHLY', trialEndsAt: null, pastDueSince: null },
  });
  const v = version(await ana.upload('/account/photo', png()));
  const { body } = await ana.get('/team');
  expect(body.members).toMatchObject([{ photo: { userId, version: v } }]);
});
