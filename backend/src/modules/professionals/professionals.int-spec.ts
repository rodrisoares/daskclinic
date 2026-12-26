import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Client } from 'pg';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { AppModule } from '../../app.module';
import { runAsClinic, runAsSystem } from '../../common/context/request-context';
import { backgroundDone } from '../../common/utils/in-background';
import { PrismaService } from '../../prisma/prisma.service';
import { type Answer, Browser, outcome } from '../../test/auth/browser';
import { png } from '../../test/images';
import { testAppRoleUrl } from '../../test/integration/test-database';
import {
  connectTestClient,
  inRollback,
  sqlState,
} from '../../test/integration/test-pg';
import { EMAIL_PROVIDER } from '../email/email.service';
import type { ServiceView } from '../services/catalog-view';
import { INITIAL_CATEGORIES } from '../services/initial-categories';
import { SERVICE_COLORS } from '../services/services.dto';
import { uploadsRoot } from '../storage/uploads-root';
import type { MyProfessionalView } from './my-professional.service';
import type { ProfessionalsView } from './professionals.service';

const PASSWORD = 'Senha-forte1';
const id = (n: number) => `0000000${n}-eeee-4000-8000-000000000000`;
const [CLINIC, OTHER, ANA, BIA, CARLA, PRICES] = [1, 2, 3, 4, 5, 6].map(id);
const [ANA_IN, BIA_IN, CARLA_IN] = [11, 12, 13].map((n) =>
  id(1).replace(/^\d+/, String(n).padStart(8, '0')),
);
const MORNING = { opensAt: '08:00', closesAt: '12:00' };

/** Quem atende no banco de teste, com o papel da API e o RLS. */
describe('profissionais no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  let admin: Client;
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let ana: Browser;
  let carla: Browser;
  /** Dona da outra clínica, que também atende. */
  let bia: Browser;

  const rows = async (sql: string, values: unknown[] = []) =>
    (await admin.query<Record<string, unknown>>(sql, values)).rows;
  const clean = async () => {
    await backgroundDone();
    await admin.query(
      `TRUNCATE "User", "Session", "Clinic", "ClinicMember", "PriceTable",
                "Subscription", "EmailLog", "PlatformAuditLog" CASCADE`,
    );
  };
  const enter = async (userId: string, ip: string) => {
    const browser = new Browser(app, ip);
    const res = await browser.login(`${userId}@exemplo.com`, PASSWORD);
    expect(outcome(res)).toBe('200');
    return browser;
  };
  const view = ({ body }: Answer) => body as unknown as ProfessionalsView;
  const mine = ({ body }: Answer) => body as unknown as MyProfessionalView;
  /** O trecho da migration que cria os perfis de quem já atendia. */
  const [firstProfiles] = /INSERT INTO "ProfessionalProfile"[^;]+;/.exec(
    readFileSync(
      resolve(
        __dirname,
        '../../prisma/migrations/20270102120000_professionals/migration.sql',
      ),
      'utf8',
    ),
  ) ?? [''];
  const service = async (from: Browser, name = 'Limpeza') => {
    const { categories } = view(await from.get('/professionals'));
    const res = await from.post('/services', {
      ...{ name, kind: 'PROCEDURE', categoryId: categories[0].id },
      ...{ durationMinutes: 60, priceCents: 18000, color: '#D6457A' },
      ...{ prepMinutes: 0, showOnline: false, showPriceOnline: true },
      ...{ isActive: true, protocolSteps: [{ text: 'Um' }] },
    });
    return (res.body as unknown as ServiceView).id;
  };
  const audits = () =>
    rows(
      `SELECT action, "clinicId", "actorUserId", changes FROM "AuditLog"
        WHERE action LIKE 'professional.%' ORDER BY "createdAt"`,
    );

  beforeAll(async () => {
    admin = await connectTestClient();
    process.env.DATABASE_URL = testAppRoleUrl();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EMAIL_PROVIDER)
      .useValue({ name: 'teste', send: () => Promise.resolve('id') })
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false, rawBody: true },
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await clean();
    await app.close();
    await admin.end();
    process.env.DATABASE_URL = originalUrl;
    await rm(join(uploadsRoot(), 'clinics', CLINIC), {
      recursive: true,
      force: true,
    });
  });
  beforeEach(async () => {
    await clean();
    const passwordHash = await hash(PASSWORD, 4);
    for (const [userId, name] of [
      ...[
        [ANA, 'Ana Lima'],
        [BIA, 'Bia Reis'],
      ],
      [CARLA, 'Carla Souza'],
    ]) {
      await admin.query(
        `INSERT INTO "User" (id, name, email, "passwordHash", "updatedAt") VALUES ($1, $2, $3, $4, now())`,
        [userId, name, `${userId}@exemplo.com`, passwordHash],
      );
    }
    await admin.query(
      `INSERT INTO "PriceTable" (id, number, "baseMonthlyCents", "seatMonthlyCents", "semiannualDiscountPct", "annualDiscountPct", "validFrom") VALUES ($1, 1, 7990, 2290, 10, 25, now())`,
      [PRICES],
    );
    for (const [clinicId, slug] of [
      [CLINIC, 'modelo-pro'],
      [OTHER, 'outra-pro'],
    ]) {
      await admin.query(
        `INSERT INTO "Clinic" (id, name, slug, "updatedAt") VALUES ($1, $2, $2, now())`,
        [clinicId, slug],
      );
      await admin.query(
        `INSERT INTO "Subscription" (id, "clinicId", "priceTableId", status, cycle, seats, "updatedAt") VALUES ($1, $2, $3, 'ACTIVE', 'MONTHLY', 3, now())`,
        [randomUUID(), clinicId, PRICES],
      );
      for (const { sortOrder, name } of INITIAL_CATEGORIES) {
        await admin.query(
          `INSERT INTO "ServiceCategory" (id, "clinicId", "sortOrder", name, "updatedAt") VALUES ($1, $2, $3, $4, now())`,
          [randomUUID(), clinicId, sortOrder, name],
        );
      }
      await admin.query(
        `INSERT INTO "BusinessHours" (id, "clinicId", weekday, "opensAt", "closesAt") VALUES ($1, $2, 1, '08:00', '18:00')`,
        [randomUUID(), clinicId],
      );
    }
    for (const [memberId, clinicId, userId, role, isOwner, alsoAttends] of [
      ...[[ANA_IN, CLINIC, ANA, 'OWNER', true, false]],
      ...[[CARLA_IN, CLINIC, CARLA, 'PROFESSIONAL', false, false]],
      [BIA_IN, OTHER, BIA, 'OWNER', true, true],
    ]) {
      await admin.query(
        `INSERT INTO "ClinicMember" (id, "clinicId", "userId", role, "isHolder", "alsoAttends", "joinedAt", "updatedAt")
         VALUES ($1, $2, $3, $4::"ClinicRole", $5, $6, now(), now())`,
        [memberId, clinicId, userId, role, isOwner, alsoAttends],
      );
    }
    await admin.query(firstProfiles);
    ana = await enter(ANA, '203.0.113.91');
    bia = await enter(BIA, '203.0.113.92');
    carla = await enter(CARLA, '203.0.113.93');
  });

  it('a migration dá o perfil a quem já atendia, com as cores em ordem', async () => {
    expect(
      await rows(
        `SELECT "memberId", "displayName", color, "showOnline", "isActive", specialty, council
           FROM "ProfessionalProfile" ORDER BY "displayName"`,
      ),
    ).toEqual(
      [
        [BIA_IN, 'Bia Reis'],
        [CARLA_IN, 'Carla Souza'],
      ].map(([memberId, displayName]) => ({
        ...{ memberId, displayName, color: SERVICE_COLORS[0] },
        ...{ showOnline: false, isActive: true },
        ...{ specialty: null, council: null },
      })),
    );
    await inRollback(admin, async () => {
      await admin.query('DELETE FROM "ProfessionalProfile"');
      for (let i = 1; i <= 7; i += 1) {
        const userId = randomUUID();
        await admin.query(
          `INSERT INTO "User" (id, name, email, "passwordHash", "updatedAt") VALUES ($1, $2, $3, 'x', now())`,
          [userId, `Pessoa ${i}`, `${userId}@exemplo.com`],
        );
        await admin.query(
          `INSERT INTO "ClinicMember" (id, "clinicId", "userId", role, "isActive", "deactivatedAt", "joinedAt", "updatedAt")
           VALUES ($1, $2, $3, 'PROFESSIONAL', $4, $5, now() + $6 * interval '1 day', now())`,
          [
            ...[randomUUID(), CLINIC, userId, i !== 2],
            ...[i === 2 ? new Date() : null, i],
          ],
        );
      }
      await admin.query(firstProfiles);
      const made = await rows(
        `SELECT "displayName", color FROM "ProfessionalProfile" p
           JOIN "ClinicMember" m ON m.id = p."memberId"
          WHERE p."clinicId" = $1 ORDER BY m."joinedAt"`,
        [CLINIC],
      );
      // Quem está desativado não ganha perfil, nem gasta uma cor.
      expect(made.map(({ displayName }) => displayName)).toEqual([
        ...['Carla Souza', 'Pessoa 1', 'Pessoa 3', 'Pessoa 4'],
        ...['Pessoa 5', 'Pessoa 6', 'Pessoa 7'],
      ]);
      expect(made.map(({ color }) => color)).toEqual([
        ...[...SERVICE_COLORS, SERVICE_COLORS[0]],
      ]);
    });
  });

  it('o perfil, a grade e os serviços, cada clínica com os seus', async () => {
    const serviceId = await service(ana);
    const theirs = await service(bia);
    const [{ id: carlaId }] = view(
      await ana.get('/professionals'),
    ).professionals;
    const path = `/professionals/${carlaId}`;
    const saved = await ana.patch(path, {
      ...{ displayName: 'Dra. Carla 💉', showOnline: true },
      week: [{ weekday: 1, periods: [MORNING] }],
      addServiceIds: [serviceId],
    });
    expect(view(saved).professionals).toMatchObject([
      {
        ...{ displayName: 'Dra. Carla 💉', showOnline: true },
        ...{ serviceIds: [serviceId], userId: CARLA },
      },
    ]);
    expect(await audits()).toMatchObject([
      { action: 'professional.changed', clinicId: CLINIC, actorUserId: ANA },
      {
        action: 'professional.schedule_changed',
        changes: { week: { 1: { from: [] } } },
      },
    ]);
    // O serviço de outra clínica não entra, e o perfil não abre lá.
    expect(outcome(await ana.patch(path, { addServiceIds: [theirs] }))).toBe(
      '400 VALIDATION_ERROR',
    );
    expect(outcome(await bia.patch(path, { displayName: 'X' }))).toBe(
      '404 NOT_FOUND',
    );
    expect(
      view(await bia.get('/professionals')).professionals.map(
        ({ name }) => name,
      ),
    ).toEqual(['Bia Reis']);
    const seen = (clinicId: string) =>
      runAsClinic(clinicId, async () => [
        await prisma.professionalProfile.count(),
        await prisma.workSchedule.count(),
        await prisma.professionalService.count(),
      ]);
    expect(await seen(CLINIC)).toEqual([1, 1, 1]);
    expect(await seen(OTHER)).toEqual([1, 0, 0]);
    expect(await runAsSystem(() => prisma.professionalProfile.count())).toBe(0);
  });

  it('o horário que encolhe corta a grade, na mesma gravação', async () => {
    const week = [{ weekday: 1, periods: [MORNING] }];
    await carla.patch('/my-professional', { week });
    const save = (opensAt: string, closesAt: string) =>
      ana.patch('/clinic-settings/hours', {
        week: [{ weekday: 1, periods: [{ opensAt, closesAt }] }],
      });
    expect(outcome(await save('10:00', '11:00'))).toBe('200');
    expect(outcome(await save('08:00', '18:00'))).toBe('200');
    const { professional } = mine(await carla.get('/my-professional'));
    expect(professional.week[0].periods).toEqual([
      { opensAt: '10:00', closesAt: '11:00' },
    ]);
    const [cut] = await rows(
      `SELECT changes FROM "AuditLog" WHERE changes ? 'schedules'`,
    );
    expect(cut.changes).toMatchObject({
      schedules: [
        { name: 'Carla Souza', week: { 1: expect.anything() as object } },
      ],
    });
  });

  it('desativar e reativar devolve tudo como estava', async () => {
    const serviceId = await service(ana);
    const [{ id: carlaId }] = view(
      await ana.get('/professionals'),
    ).professionals;
    const before = view(
      await ana.patch(`/professionals/${carlaId}`, {
        ...{ showOnline: true, color: SERVICE_COLORS[3] },
        week: [{ weekday: 1, periods: [MORNING] }],
        addServiceIds: [serviceId],
      }),
    ).professionals[0];
    const act = (action: string) =>
      ana.post(`/team/members/${CARLA_IN}/${action}`, { password: PASSWORD });
    expect(outcome(await act('deactivate'))).toBe('200');
    expect(view(await ana.get('/professionals')).professionals).toEqual([]);
    expect(outcome(await act('reactivate'))).toBe('200');
    const [after] = view(await ana.get('/professionals')).professionals;
    expect(after).toEqual({ ...before, joinedAt: after.joinedAt });
  });

  it('a versão própria, o aviso no sino e quem atende', async () => {
    const serviceId = await service(ana);
    // A dona passa a atender, e ganha a segunda cor.
    await ana.post('/team/attendance', { alsoAttends: true });
    const people = view(await ana.get('/professionals')).professionals;
    expect(people.map(({ name, color }) => [name, color])).toEqual([
      ['Ana Lima', SERVICE_COLORS[1]],
      ['Carla Souza', SERVICE_COLORS[0]],
    ]);
    const saved = await ana.patch(`/services/${serviceId}`, {
      professionals: people.map((one) => ({ id: one.id, performs: true })),
    });
    expect((saved.body as unknown as ServiceView).professionals).toMatchObject([
      ...[
        { performs: true, isMe: true },
        { performs: true, isMe: false },
      ],
    ]);
    const own = `/my-professional/protocols/${serviceId}`;
    const steps = [{ text: 'Meu\0 💉' }];
    const seenAt = async () =>
      mine(await carla.get('/my-professional')).protocols[0].clinic?.updatedAt;
    const body = { steps, seenAt: await seenAt() };
    for (const browser of [ana, carla]) {
      expect(outcome(await browser.send('PUT', own, body))).toBe('200');
    }
    expect(
      outcome(
        await ana.send('PUT', `/services/${serviceId}/protocol`, {
          steps: [{ text: 'Novo' }],
        }),
      ),
    ).toBe('200');
    expect(
      await rows(
        `SELECT "userId", "clinicId", body, link FROM "Notification"
          WHERE kind = 'service.protocol_changed'`,
      ),
    ).toEqual([
      {
        ...{ userId: CARLA, clinicId: CLINIC },
        body: 'Ana Lima mudou o protocolo de Limpeza. Confira a sua versão.',
        link: '/app/meu-perfil/protocolos',
      },
    ]);
    const outdated = async (browser: Browser) =>
      mine(await browser.get('/my-professional')).protocols[0].own?.isOutdated;
    expect([await outdated(ana), await outdated(carla)]).toEqual([true, true]);
    expect(
      outcome(await carla.post(`${own}/check`, { seenAt: body.seenAt })),
    ).toBe('409 CONFLICT');
    const seen = { seenAt: await seenAt() };
    expect(outcome(await carla.post(`${own}/check`, seen))).toBe('200');
    expect(await outdated(carla)).toBe(false);
    expect(mine(await carla.del(own)).protocols[0].own).toBeNull();
    // Na outra clínica, o serviço não existe.
    expect(outcome(await bia.send('PUT', own, body))).toBe('404 NOT_FOUND');
  });

  it('a foto conta no espaço da clínica e só abre nela', async () => {
    const used = async () =>
      Number(
        (
          await rows(
            'SELECT "storageUsedBytes" u FROM "Clinic" WHERE id = $1',
            [CLINIC],
          )
        )[0].u,
      );
    const res = await carla.upload('/my-professional/photo', png(80));
    const { id: carlaId, photo } = mine(res).professional;
    expect(photo).not.toBeNull();
    expect(await used()).toBe(80);
    const path = `/professionals/${carlaId}/photo`;
    expect((await ana.get(path)).bytes).toEqual(png(80));
    expect(outcome(await bia.get(path))).toBe('404 NOT_FOUND');
    expect(outcome(await ana.del(path))).toBe('200');
    expect(await used()).toBe(0);
  });

  describe('o banco também confere', () => {
    let carlaId: string;
    let serviceId: string;
    beforeEach(async () => {
      serviceId = await service(ana);
      carlaId = view(await ana.get('/professionals')).professionals[0].id;
    });
    /** O código do erro ao gravar, ou "ok". Nada fica no banco. */
    const attempt = (table: string, row: object) =>
      inRollback(admin, () => {
        const columns = Object.keys(row);
        return admin
          .query(
            `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join()})
             VALUES (${columns.map((_, i) => `$${i + 1}`).join()})`,
            Object.values(row),
          )
          .then(
            () => 'ok',
            (err: unknown) => sqlState(err),
          );
      });
    const steps = (count: number) =>
      JSON.stringify(Array.from({ length: count }, () => ({ text: 'a' })));
    const version = (own: string | null, seen: string | null, at = true) => ({
      ...{ protocolSteps: own, protocolSeenSteps: seen },
      protocolUpdatedAt: at ? new Date() : null,
    });
    const CHECK = '23514';

    it('os limites da grade e dos valores próprios', async () => {
      const period = (changes: object) =>
        attempt('WorkSchedule', {
          ...{ id: id(9), clinicId: CLINIC, professionalId: carlaId },
          ...{ weekday: 1, ...MORNING, ...changes },
        });
      expect(await period({})).toBe('ok');
      for (const changes of [
        ...[{ weekday: 0 }, { weekday: 8 }, { closesAt: '08:00' }],
        ...[{ opensAt: '8:00' }, { closesAt: '24:00' }],
      ]) {
        expect([changes, await period(changes)]).toEqual([changes, CHECK]);
      }
      expect(await period({ clinicId: OTHER })).toBe('23503');

      const link = (changes: object) =>
        attempt('ProfessionalService', {
          ...{ id: id(9), clinicId: CLINIC, professionalId: carlaId },
          ...{ serviceId, updatedAt: new Date(), ...changes },
        });
      for (const changes of [
        ...[{}, { priceCents: 0, durationMinutes: 5 }],
        ...[{ priceCents: 9_999_999, durationMinutes: 720 }],
        ...[version(steps(1), steps(50))],
      ]) {
        expect([changes, await link(changes)]).toEqual([changes, 'ok']);
      }
      for (const changes of [
        ...[{ priceCents: -1 }, { priceCents: 10_000_000 }],
        ...[{ durationMinutes: 4 }, { durationMinutes: 721 }],
        ...[version(steps(1), null), version(null, steps(1))],
        ...[version(steps(1), steps(1), false), version(null, null)],
        ...[version(steps(0), steps(1)), version(steps(51), steps(1))],
        ...[version('{}', steps(1)), { protocolUpdatedById: CARLA }],
      ]) {
        expect([changes, await link(changes)]).toEqual([changes, CHECK]);
      }
      expect(await link({ clinicId: OTHER })).toBe('23503');
    });

    it('os textos e a cor do perfil, e um perfil por vínculo', async () => {
      const made = (changes: object) =>
        attempt('ProfessionalProfile', {
          ...{ id: id(9), clinicId: CLINIC, memberId: ANA_IN },
          ...{ displayName: 'Ana', color: '#D6457A', updatedAt: new Date() },
          ...changes,
        });
      expect(await made({})).toBe('ok');
      for (const changes of [
        ...[{ displayName: ' ' }, { specialty: '' }, { council: ' ' }],
        { color: '#d6457a' },
      ]) {
        expect([changes, await made(changes)]).toEqual([changes, CHECK]);
      }
      expect(await made({ memberId: CARLA_IN })).toBe('23505');
      expect(await made({ memberId: BIA_IN })).toBe('23503');
    });
  });
});
