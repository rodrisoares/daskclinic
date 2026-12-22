import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { hashSync } from 'bcrypt';
import type { AddressInfo } from 'node:net';
import type { Client } from 'pg';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { AppModule } from '../../app.module';
import { runAsUser } from '../../common/context/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { Browser, FRONT, outcome } from '../../test/auth/browser';
import { testAppRoleUrl } from '../../test/integration/test-database';
import { connectTestClient } from '../../test/integration/test-pg';
import { EMAIL_PROVIDER } from '../email/email.service';
import type { NotificationPage } from './notification-types';
import { NotificationsService } from './notifications.service';

const PASSWORD = 'Senha-forte1';
const id = (n: number) => `0000000${n}-bbbb-4000-8000-000000000000`;
const [ANA, BIA, STAFF, MODELO, JARDINS] = [1, 2, 3, 4, 5].map(id);

/** O sino no banco de teste, com o papel da API: RLS, gatilhos e tempo real. */
describe('avisos no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  let admin: Client;
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let notifications: NotificationsService;
  let browser: Browser;
  let base: string;

  const clean = () =>
    admin.query(
      `TRUNCATE "User", "Session", "Clinic", "ClinicMember", "Notification",
                "EmailLog" CASCADE`,
    );
  const rows = async <T>(sql: string) =>
    (await admin.query(sql)).rows as unknown as T[];
  const send = (title: string, body = 'texto', more: object = {}) =>
    notifications.send(ANA, [
      {
        clinicId: MODELO,
        kind: 'x',
        category: 'stock',
        title,
        body,
        link: '/app/estoque',
        screen: 'Estoque',
        ...more,
      },
    ]);
  const list = async (query = '') =>
    (await browser.get(`/notifications${query}`))
      .body as unknown as NotificationPage;
  const search = async (text: string) =>
    (await list(`?search=${encodeURIComponent(text)}`)).items.map(
      (item) => item.title,
    );

  beforeAll(async () => {
    admin = await connectTestClient();
    process.env.DATABASE_URL = testAppRoleUrl();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EMAIL_PROVIDER)
      .useValue({ name: 'teste', send: () => Promise.resolve('x') })
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false, rawBody: true },
    );
    configureApp(app);
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address() as AddressInfo;
    base = `http://127.0.0.1:${port}/api`;
    prisma = app.get(PrismaService);
    notifications = app.get(NotificationsService);
  });

  beforeEach(async () => {
    await clean();
    const hash = hashSync(PASSWORD, 4);
    for (const [userId, name, role] of [
      [ANA, 'ana', null],
      [BIA, 'bia', null],
      [STAFF, 'staff', 'SUPER_ADMIN'],
    ]) {
      await admin.query(
        `INSERT INTO "User" (id, name, email, "passwordHash", "platformRole", "updatedAt")
         VALUES ($1, $2::text, $2::text || '@exemplo.com', $3, $4::"PlatformRole", now())`,
        [userId, name, hash, role],
      );
    }
    for (const [clinicId, slug] of [
      [MODELO, 'modelo'],
      [JARDINS, 'jardins'],
    ]) {
      await admin.query(
        `INSERT INTO "Clinic" (id, name, slug, "updatedAt") VALUES ($1, $2::text, $2::text, now())`,
        [clinicId, slug],
      );
      await admin.query(
        `INSERT INTO "ClinicMember" (id, "clinicId", "userId", role, "isHolder", "updatedAt")
         VALUES (gen_random_uuid(), $1, $2, 'OWNER', true, now())`,
        [clinicId, ANA],
      );
    }
    browser = new Browser(app);
    await browser.login('ana@exemplo.com', PASSWORD);
    await browser.post('/auth/clinic', { clinicId: MODELO });
  });

  afterAll(async () => {
    await app.close();
    await clean();
    await admin.end();
    process.env.DATABASE_URL = originalUrl;
  });

  it('busca sem acento, e o % e o _ são só letras', async () => {
    await send('Orçamento aceito', 'Desconto de 15% para a Renata');
    await send('Estoque baixo', 'Ácido_hialurônico');
    expect(await search('ORÇAMENTO  ACEITO')).toEqual(['Orçamento aceito']);
    expect(await search('acido')).toEqual(['Estoque baixo']);
    expect(await search('%')).toEqual(['Orçamento aceito']);
    expect(await search('_')).toEqual(['Estoque baixo']);
    expect(await search('\\')).toEqual([]);
  });

  it('o período aceita o ano pela metade e os extremos', async () => {
    await send('Orçamento aceito', 'Hoje');
    const total = async (query: string) => (await list(`?${query}`)).total;
    expect(await total('from=0009-12-31')).toBe(1);
    expect(await total('to=0000-01-01')).toBe(0);
    expect(await total('from=9999-12-31&to=9999-12-31')).toBe(0);
    expect(await total('to=9999-12-31&page=99999999999')).toBe(1);
    const wrong = await browser.get('/notifications?from=2026-02-30');
    expect(wrong.status).toBe(400);
  });

  it('adia, volta para o topo, remove, limpa e desfaz', async () => {
    await send('a');
    await send('b');
    const [b, a] = (await list()).items;
    const act = (action: string, body: object) =>
      browser.post(`/notifications/${action}`, body);

    const tomorrow = new Date(Date.now() + 86_400_000);
    const until = `${tomorrow.toISOString().slice(0, 10)}T09:00`;
    expect(outcome(await act('snooze', { ids: [a.id], until }))).toBe('200');
    expect((await list('?tab=snoozed')).items[0].snoozedUntil).toBe(
      new Date(`${until}:00-03:00`).toISOString(),
    );
    await act('cancel-snooze', { ids: [a.id] });
    const { body: bell } = await browser.get('/notifications/bell');
    expect(bell).toMatchObject({ unread: 2, items: [{ id: a.id }, {}] });

    await act('read', { ids: [b.id], isRead: true });
    const cleared = await act('clear-read', {});
    expect(cleared.body).toMatchObject({ changed: 1 });
    expect((await list()).total).toBe(1);
    await act('undo', { undo: cleared.body.undo });
    expect((await list()).tabs).toMatchObject({ all: 2, read: 1 });
  });

  it('o banco recusa adiar ou remover um fixo', async () => {
    await send('fixo', 'x', { isFixed: true });
    for (const column of ['snoozedUntil', 'removedAt']) {
      await expect(
        runAsUser(ANA, () =>
          prisma.notification.updateMany({ data: { [column]: new Date() } }),
        ),
      ).rejects.toThrow(/Notification_fixed_stays/);
    }
  });

  it('cada pessoa só vê e só muda os seus', async () => {
    await send('da ana');
    const seen = await runAsUser(BIA, () => prisma.notification.findMany());
    expect(seen).toEqual([]);
    const { count } = await runAsUser(BIA, () =>
      prisma.notification.updateMany({ data: { readAt: new Date() } }),
    );
    expect(count).toBe(0);
    await expect(
      runAsUser(BIA, () =>
        prisma.notification.create({
          data: {
            userId: ANA,
            kind: 'x',
            category: 'x',
            title: 'x',
            body: 'x',
            link: '/',
            screen: 'x',
          },
        }),
      ),
    ).rejects.toThrow(/42501/);
  });

  it('um navegador novo põe o aviso nas duas clínicas, e ler numa lê na outra', async () => {
    await new Browser(app, '198.51.100.9').login('ana@exemplo.com', PASSWORD);
    const saved = () =>
      rows<{ clinicId: string; read: boolean }>(
        `SELECT "clinicId", "readAt" IS NOT NULL AS read FROM "Notification" ORDER BY "clinicId"`,
      );
    for (let i = 0; i < 50 && (await saved()).length < 2; i += 1) {
      await new Promise((done) => setTimeout(done, 20));
    }
    expect(await saved()).toEqual([
      { clinicId: MODELO, read: false },
      { clinicId: JARDINS, read: false },
    ]);
    await browser.post('/notifications/read-all');
    expect((await saved()).every(({ read }) => read)).toBe(true);
  });

  it('o "não fui eu" encerra e bloqueia, com o registro nas duas clínicas', async () => {
    const token = 'a'.repeat(43);
    await admin.query(
      `UPDATE "Session" SET "notMeExpiresAt" = now() AT TIME ZONE 'UTC' + interval '1 hour',
              "notMeTokenHash" = encode(sha256($1::bytea), 'hex')`,
      [token],
    );
    const res = await browser.post('/auth/password/not-me', { token });
    expect(outcome(res)).toBe('200');
    expect(outcome(await browser.get('/auth/session'))).toBe(
      '401 SESSION_ENDED',
    );
    expect(outcome(await browser.login('ana@exemplo.com', PASSWORD))).toBe(
      '403 PASSWORD_LOCKED',
    );
    expect(
      await rows(
        `SELECT "clinicId" FROM "AuditLog" WHERE action = 'access.not_recognized' ORDER BY 1`,
      ),
    ).toEqual([{ clinicId: MODELO }, { clinicId: JARDINS }]);
  });

  it('o tempo real avisa a pessoa, e só ela, com o CORS do front', async () => {
    const abort = new AbortController();
    const res = await fetch(`${base}/notifications/stream`, {
      signal: abort.signal,
      headers: {
        origin: FRONT,
        cookie: [...browser.jar].map((pair) => pair.join('=')).join('; '),
      },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(res.headers.get('access-control-allow-origin')).toBe(FRONT);
    expect(res.headers.get('access-control-allow-credentials')).toBe('true');

    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let text = '';
    const readUntil = async (wanted: string) => {
      while (!text.includes(wanted)) {
        const { value, done } = await reader.read();
        if (done) throw new Error(`Fechou antes de "${wanted}": ${text}`);
        text += value;
      }
    };
    await readUntil('"live":true');
    await runAsUser(BIA, () =>
      prisma.notification.create({
        data: {
          userId: BIA,
          kind: 'x',
          category: 'x',
          title: 'x',
          body: 'x',
          link: '/',
          screen: 'x',
        },
      }),
    );
    await new Promise((done) => setTimeout(done, 500));
    expect(text).not.toContain('changed');
    await send('novo');
    await readUntil('event: changed');
    abort.abort();
  });

  it('sem login, o tempo real não abre', async () => {
    const res = await fetch(`${base}/notifications/stream`);
    expect(res.status).toBe(401);
  });
});
