import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { AppModule } from '../../app.module';
import { backgroundDone } from '../../common/utils/in-background';
import {
  DEFAULT_TIME_ZONE,
  endOfDay,
  localDate,
} from '../../common/utils/zoned-time';
import { Browser, outcome } from '../../test/auth/browser';
import { testAppRoleUrl } from '../../test/integration/test-database';
import { connectTestClient } from '../../test/integration/test-pg';
import { totpCodeAt } from '../auth/two-factor/totp';
import type { OutgoingEmail } from '../email/email-provider';
import { EMAIL_PROVIDER } from '../email/email.service';
import { INITIAL_TAGS } from '../patients/initial-tags';
import { INITIAL_CATEGORIES } from '../services/initial-categories';
import { PriceChangesService } from '../prices/price-changes.service';
import type {
  ClinicDetail,
  ClinicListView,
} from './clinics/clinics-view.service';
import type {
  AcceptancesView,
  DocumentTextView,
  DocumentView,
} from './documents/documents.service';
import type { PlatformPricesView } from './prices/platform-prices.service';

const PASSWORD = 'Senha-forte1';
const DAY_MS = 24 * 60 * 60_000;
const id = (n: number) =>
  `000000${String(n).padStart(2, '0')}-ffff-4000-8000-000000000000`;
const [CLINIC, BRUNO, JULIA, FERNANDA, TERMS, PRIVACY, CONTRACT, PRICES] = [
  1, 2, 3, 4, 5, 6, 7, 8,
].map(id);
/** Outros a cada teste: o limite de envios fica na memória da API. */
let ANA = '';
let SIMONE = '';
const inDays = (days: number) =>
  localDate(new Date(Date.now() + days * DAY_MS), DEFAULT_TIME_ZONE);
const br = (day: string) => day.split('-').reverse().join('/');

/** O painel da plataforma no banco de teste, com o papel da API. */
describe('painel da plataforma no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  const sent: OutgoingEmail[] = [];
  let admin: Client;
  let app: NestFastifyApplication;
  let bruno: Browser;
  let julia: Browser;
  let ana: Browser;

  const rows = async (sql: string, values: unknown[] = []) =>
    (await admin.query<Record<string, unknown>>(sql, values)).rows;
  const clean = async () => {
    await backgroundDone();
    await admin.query(
      `TRUNCATE "User", "Session", "Clinic", "ClinicMember", "ClinicInvite",
                "SeatChange", "PriceTable", "PriceChange", "Subscription",
                "LegalDocumentVersion", "EmailLog", "PlatformAuditLog" CASCADE`,
    );
  };
  const addPerson = (
    userId: string,
    name: string,
    email: string,
    passwordHash: string,
    platformRole: string | null = null,
  ) =>
    admin.query(
      `INSERT INTO "User" (id, name, email, "passwordHash", "platformRole", "updatedAt") VALUES ($1, $2, $3, $4, $5::"PlatformRole", now())`,
      [userId, name, email, passwordHash, platformRole],
    );
  const addMember = (userId: string, role: string) =>
    admin.query(
      `INSERT INTO "ClinicMember" (id, "clinicId", "userId", role, "isHolder", "updatedAt")
       VALUES ($1, $2, $3, $4::"ClinicRole", $5, now())`,
      [randomUUID(), CLINIC, userId, role, role === 'OWNER'],
    );
  const enter = async (email: string, isStaff = false) => {
    const browser = new Browser(app, `203.0.113.${email.length}`);
    expect(outcome(await browser.login(email, PASSWORD))).toBe('200');
    if (!isStaff) return browser;
    const setup = await browser.post('/auth/two-factor/setup', {});
    const secret = setup.body.secret as string;
    expect(
      outcome(
        await browser.post('/auth/two-factor/enable', {
          code: totpCodeAt(secret, Date.now()),
        }),
      ),
    ).toBe('200');
    return browser;
  };
  const mailsTo = async (email: string) => {
    await backgroundDone();
    return sent.filter(({ to }) => to === email);
  };
  const tokenIn = (mail: OutgoingEmail | undefined) =>
    /#token=(\S+)/.exec(mail?.text ?? '')?.[1] ?? '';
  const bellOf = async (userId: string) => {
    await backgroundDone();
    return rows(
      `SELECT title, body, link FROM "Notification" WHERE "userId" = $1 ORDER BY "createdAt"`,
      [userId],
    );
  };
  const detail = async (clinicId = CLINIC, from = bruno) =>
    (await from.get(`/platform/clinics/${clinicId}`))
      .body as unknown as ClinicDetail;
  const act = (path: string, body?: object, clinicId = CLINIC) =>
    bruno.post(`/platform/clinics/${clinicId}/${path}`, body);

  beforeAll(async () => {
    admin = await connectTestClient();
    process.env.DATABASE_URL = testAppRoleUrl();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EMAIL_PROVIDER)
      .useValue({
        name: 'teste',
        send: (email: OutgoingEmail) => {
          sent.push(email);
          return Promise.resolve(email.idempotencyKey);
        },
      })
      .compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false, rawBody: true },
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  beforeEach(async () => {
    await clean();
    sent.length = 0;
    ANA = randomUUID();
    SIMONE = `simone.${ANA.slice(0, 8)}@exemplo.com`;
    const passwordHash = await hash(PASSWORD, 4);
    await admin.query(
      `INSERT INTO "Clinic" (id, name, slug, "updatedAt") VALUES ($1, 'Clínica Modelo', 'modelo', now())`,
      [CLINIC],
    );
    await addPerson(ANA, 'Ana Lima', 'ana@exemplo.com', passwordHash);
    await addPerson(FERNANDA, 'Fernanda', 'fernanda@exemplo.com', passwordHash);
    await addPerson(
      BRUNO,
      'Bruno',
      'bruno@dask.com',
      passwordHash,
      'SUPER_ADMIN',
    );
    await addPerson(
      JULIA,
      'Julia',
      'julia.at@dask.com',
      passwordHash,
      'ATTENDANT',
    );
    await addMember(ANA, 'OWNER');
    await addMember(FERNANDA, 'PROFESSIONAL');
    for (const [versionId, kind] of [
      [TERMS, 'TERMS_OF_USE'],
      [PRIVACY, 'PRIVACY_POLICY'],
      [CONTRACT, 'DATA_PROCESSING_AGREEMENT'],
    ]) {
      await admin.query(
        `INSERT INTO "LegalDocumentVersion" (id, kind, version, body, "changeSummary", "effectiveAt")
         VALUES ($1, $2::"LegalDocumentKind", 1, 'Texto um', 'Primeira', now() - interval '1 day')`,
        [versionId, kind],
      );
      await admin.query(
        `INSERT INTO "LegalAcceptance" (id, "versionId", "userId", "clinicId") VALUES ($1, $2, $3, $4)`,
        [randomUUID(), versionId, ANA, CLINIC],
      );
    }
    await admin.query(
      `INSERT INTO "PriceTable" (id, number, "baseMonthlyCents", "seatMonthlyCents", "semiannualDiscountPct", "annualDiscountPct", "validFrom")
       VALUES ($1, 1, 7990, 2290, 10, 25, now() - interval '1 day')`,
      [PRICES],
    );
    await admin.query(
      `INSERT INTO "Subscription" (id, "clinicId", "priceTableId", status, cycle, seats, "trialStartedAt", "trialEndsAt", "updatedAt")
       VALUES ($1, $2, $3, 'TRIAL', 'MONTHLY', 3, now(), $4, now())`,
      [
        randomUUID(),
        CLINIC,
        PRICES,
        endOfDay(new Date(), DEFAULT_TIME_ZONE, 2),
      ],
    );
    bruno = await enter('bruno@dask.com', true);
    julia = await enter('julia.at@dask.com', true);
    ana = await enter('ana@exemplo.com');
    await backgroundDone();
    sent.length = 0;
    await admin.query(`DELETE FROM "Notification"`);
  });

  afterAll(async () => {
    await app.close();
    await clean();
    await admin.end();
    process.env.DATABASE_URL = originalUrl;
  });

  const newClinic = async (email = SIMONE, name = 'Espaço Vitta') => {
    const res = await bruno.post('/platform/clinics', {
      ...{ name, type: 'BODY', holderName: 'Simone Barros' },
      ...{ holderEmail: email, seats: 2, cycle: 'ANNUAL' },
    });
    expect(outcome(res)).toBe('200');
    return res.body as unknown as { clinic: ClinicDetail; inviteLink: string };
  };
  const acceptInvite = (token: string) =>
    new Browser(app, '198.51.100.9').post('/auth/invite/accept', {
      ...{ token, name: 'Simone Barros', password: PASSWORD },
      acceptedVersionIds: [TERMS, PRIVACY, CONTRACT],
    });

  it('o super admin vê os valores, e o atendente não', async () => {
    const list = (await bruno.get('/platform/clinics'))
      .body as unknown as ClinicListView;
    expect(list).toMatchObject({
      total: 1,
      counts: { ALL: 1, TRIAL: 1 },
      items: [
        {
          ...{ name: 'Clínica Modelo', monthlyCents: 12570, usedSeats: 1 },
          holder: { email: 'ana@exemplo.com' },
        },
      ],
      attention: { trials: [{ id: CLINIC }], graces: [] },
    });
    const theirs = await julia.get('/platform/clinics');
    expect(outcome(theirs)).toBe('200');
    expect(JSON.stringify(theirs.body)).not.toContain('12570');
    expect(await detail(CLINIC, julia)).toMatchObject({
      ...{ monthlyCents: null, baseCents: null, priceTableNumber: null },
      members: [{ name: 'Ana Lima', isHolder: true }, { name: 'Fernanda' }],
    });
  });

  it('o atendente não muda nada, e quem é da clínica não entra', async () => {
    const path = `/platform/clinics/${CLINIC}`;
    for (const res of [
      await julia.post(`${path}/unblock`, {}),
      await julia.post(`${path}/seats`, {
        seats: 4,
        currentSeats: 3,
        reason: 'x',
      }),
      await julia.get('/platform/prices'),
      await julia.get('/platform/documents'),
      await ana.get('/platform/clinics'),
      await ana.get(path),
      await ana.get('/platform/prices'),
    ]) {
      expect(outcome(res)).toBe('403 FORBIDDEN');
    }
    expect(outcome(await new Browser(app).get(path))).toBe('401 UNAUTHORIZED');
    expect(outcome(await bruno.get(`/platform/clinics/${id(77)}`))).toBe(
      '404 NOT_FOUND',
    );
  });

  it('cria a clínica, e o teste só começa no aceite', async () => {
    const { clinic, inviteLink } = await newClinic();
    expect(clinic).toMatchObject({
      ...{ situation: 'TRIAL', trialEndsAt: null, holder: null, type: 'BODY' },
      holderInvite: { email: SIMONE, status: 'PENDING' },
      can: { block: true, extendTrial: false, changeSeats: true },
      history: [{ action: 'clinic.created', actorName: 'Bruno' }],
    });
    expect(
      await rows(
        `SELECT "sortOrder", name FROM "ServiceCategory" WHERE "clinicId" = $1 ORDER BY 1`,
        [clinic.id],
      ),
    ).toEqual(INITIAL_CATEGORIES);
    const tags = await rows(
      `SELECT name FROM "PatientTag" WHERE "clinicId" = $1`,
      [clinic.id],
    );
    expect(tags.map(({ name }) => name).sort()).toEqual(
      [...INITIAL_TAGS].sort(),
    );
    const [mail] = await mailsTo(SIMONE);
    expect(mail.subject).toBe('Sua clínica na DaskClinic: Espaço Vitta');
    expect(inviteLink).toContain(`/convite#token=${tokenIn(mail)}`);
    const token = tokenIn(mail);
    const preview = await new Browser(app).post('/auth/invite/preview', {
      token,
    });
    expect(preview.body).toMatchObject({
      ...{ becomesHolder: true, inviterName: 'A equipe da DaskClinic' },
      legalVersionIds: [TERMS, PRIVACY, CONTRACT],
    });
    expect(outcome(await acceptInvite(token))).toBe('200');
    const after = await detail(clinic.id);
    expect(after).toMatchObject({
      holder: { name: 'Simone Barros' },
      ...{ holderInvite: null, monthlyCents: 5993 + 2290 },
      trialEndsAt: endOfDay(new Date(), DEFAULT_TIME_ZONE, 7).toISOString(),
      can: { extendTrial: true },
    });
    expect(after.history.map(({ action }) => action)).toEqual([
      'clinic.trial_started',
      'clinic.created',
    ]);
    expect(await bellOf(BRUNO)).toMatchObject([
      {
        title: 'Nova clínica cadastrada',
        link: `/plataforma/clinicas/${clinic.id}`,
      },
    ]);
  });

  it('duas clínicas com o mesmo nome, criadas juntas, ganham endereços diferentes', async () => {
    await Promise.all([newClinic('a@exemplo.com'), newClinic('b@exemplo.com')]);
    expect(
      await rows(
        `SELECT slug FROM "Clinic" WHERE name = 'Espaço Vitta' ORDER BY slug`,
      ),
    ).toEqual([{ slug: 'espaco-vitta' }, { slug: 'espaco-vitta-2' }]);
  });

  it('recusa, corrige o e-mail e reenvia: o link antigo morre', async () => {
    const { clinic } = await newClinic();
    const first = tokenIn((await mailsTo(SIMONE)).at(-1));
    const guest = new Browser(app);
    expect(
      outcome(await guest.post('/auth/invite/decline', { token: first })),
    ).toBe('204');
    expect(await bellOf(BRUNO)).toMatchObject([
      { body: 'Simone Barros recusou o convite de Espaço Vitta.' },
    ]);
    expect((await detail(clinic.id)).holderInvite?.status).toBe('DECLINED');
    const path = `/platform/clinics/${clinic.id}/holder-invite`;
    const body = { name: 'Simone Barros', email: 'nova@exemplo.com' };
    expect(
      outcome(await bruno.patch(path, { ...body, password: 'Errada-123' })),
    ).toBe('400 INVALID_PASSWORD');
    const fixed = await bruno.patch(path, { ...body, password: PASSWORD });
    expect(fixed.body).toMatchObject({
      clinic: { holderInvite: { status: 'PENDING', email: body.email } },
      inviteLink: expect.stringContaining('/convite#token=') as string,
    });
    // 1 minuto entre um envio e outro.
    expect(outcome(await bruno.post(`${path}/resend`))).toBe(
      '429 RATE_LIMITED',
    );
    expect(outcome(await acceptInvite(first))).toContain('INVITE');
    expect(
      outcome(await acceptInvite(tokenIn((await mailsTo(body.email)).at(-1)))),
    ).toBe('200');
  });

  it('bloqueia e desbloqueia: ninguém entra, e o motivo não fica na clínica', async () => {
    const body = { kind: 'ABUSE', reason: 'Uso indevido', password: PASSWORD };
    expect(outcome(await act('block', { ...body, reason: ' ' }))).toBe(
      '400 VALIDATION_ERROR',
    );
    const res = await act('block', body);
    expect(res.body).toMatchObject({
      situation: 'BLOCKED',
      blocked: { kind: 'ABUSE', reason: 'Uso indevido', byName: 'Bruno' },
      can: { block: false, unblock: true },
    });
    expect(outcome(await act('block', body))).toBe('409 CONFLICT');
    expect((await mailsTo('ana@exemplo.com')).at(-1)?.text).toContain(
      'A Clínica Modelo foi bloqueada. Motivo: Abuso. Uso indevido. Enquanto',
    );
    expect(outcome(await ana.get('/team'))).not.toBe('200');
    expect(
      JSON.stringify(await rows(`SELECT details FROM "AuditLog"`)),
    ).not.toContain('Uso indevido');
    expect((await act('unblock', { note: 'Resolvido' })).body).toMatchObject({
      situation: 'TRIAL',
      history: [
        { action: 'clinic.unblocked', reason: 'Resolvido', byPlatform: true },
        { action: 'clinic.blocked', reason: 'Uso indevido' },
        { action: 'clinic.created' },
      ],
    });
    expect(outcome(await ana.get('/team'))).toBe('200');
  });

  it('estende o teste, e reabre a clínica travada quando ele acabou', async () => {
    const res = await act('extend-trial', { days: 7, reason: 'Pediu' });
    expect(res.body.trialEndsAt).toBe(
      endOfDay(new Date(), DEFAULT_TIME_ZONE, 9).toISOString(),
    );
    expect((await mailsTo('ana@exemplo.com')).at(-1)?.subject).toBe(
      'Seu teste foi estendido',
    );
    await admin.query(
      `UPDATE "Subscription" SET status = 'READ_ONLY', "trialEndsAt" = now() - interval '2 days', "readOnlySince" = now() - interval '1 day'`,
    );
    expect(await detail()).toMatchObject({
      situation: 'READ_ONLY',
      readOnlyBecause: 'TRIAL',
    });
    for (const until of [inDays(0), inDays(91), '2026-02-31']) {
      expect(outcome(await act('extend-trial', { until, reason: 'x' }))).toBe(
        '400 VALIDATION_ERROR',
      );
    }
    const until = inDays(90);
    expect(
      (await act('extend-trial', { until, reason: 'x' })).body,
    ).toMatchObject({ situation: 'TRIAL', readOnlySince: null });
  });

  it('muda as vagas sem descer abaixo das que estão em uso', async () => {
    const seats = (n: number, currentSeats: number) =>
      act('seats', { seats: n, currentSeats, reason: 'Pediu' });
    const [one, two] = await Promise.all([seats(4, 3), seats(4, 3)]);
    expect([outcome(one), outcome(two)]).toEqual(['200', '200']);
    expect(await rows(`SELECT source FROM "SeatChange"`)).toHaveLength(1);
    const [mail, ...others] = await mailsTo('ana@exemplo.com');
    expect(others).toEqual([]);
    expect(mail.text).toContain(
      'A Clínica Modelo passou de 3 para 4 vagas. O plano passa de R$ 125,70 para R$ 148,60 por mês.',
    );
    expect(outcome(await seats(2, 3))).toBe('409 CONFLICT');
    expect((await seats(1, 4)).body).toMatchObject({
      ...{ seats: 1, usedSeats: 1 },
      lastSeatChange: { from: 4, to: 1, byPlatform: true, byName: 'Bruno' },
    });
    await admin.query(
      `UPDATE "ClinicMember" SET "alsoAttends" = true WHERE "userId" = $1`,
      [ANA],
    );
    await admin.query(`UPDATE "Subscription" SET seats = 3`);
    expect((await seats(1, 3)).body.error?.message).toMatch(
      /^2 vagas estão em uso/,
    );
  });

  it('troca o e-mail pelo suporte com um clique, e derruba as sessões', async () => {
    const { members } = await detail();
    const memberId = members.find(({ name }) => name === 'Ana Lima')?.id;
    const body = {
      ...{ newEmail: 'ana.nova@exemplo.com', identity: 'VIDEO_CALL' },
      ...{ reason: 'Perdeu o acesso', password: PASSWORD },
    };
    const path = `members/${memberId}/email`;
    expect(
      outcome(await act(path, { ...body, newEmail: 'fernanda@exemplo.com' })),
    ).toBe('409 ALREADY_EXISTS');
    const res = await act(path, body);
    expect(res.body.members).toMatchObject([
      { email: 'ana@exemplo.com', pendingEmail: body.newEmail },
      {},
    ]);
    // Na clínica e no Meu perfil, a troca do suporte não pede código.
    expect((await ana.get('/account')).body.pendingEmail ?? null).toBeNull();
    const guest = new Browser(app);
    const token = tokenIn((await mailsTo(body.newEmail)).at(-1));
    const url = '/auth/email-confirm';
    expect((await guest.post(`${url}/preview`, { token })).body).toEqual({
      newEmail: body.newEmail,
    });
    const outcomes = await Promise.all([
      guest.post(url, { token }),
      guest.post(url, { token }),
    ]);
    expect(outcomes.map(outcome).sort()).toEqual([
      '204',
      '400 EMAIL_LINK_INVALID',
    ]);
    expect(outcome(await ana.get('/auth/session'))).not.toBe('200');
    expect(outcome(await guest.login(body.newEmail, PASSWORD))).toBe('200');
    expect((await detail()).history.map(({ action }) => action)).toEqual([
      'account.email_changed',
      'team.email_change_requested',
      'clinic.created',
    ]);
  });

  it('"Não fui eu" cancela a troca pedida pelo suporte e avisa quem pediu', async () => {
    const [{ id: memberId }] = (await detail()).members;
    await act(`members/${memberId}/email`, {
      ...{ newEmail: 'ana.nova@exemplo.com', identity: 'PHONE_CALL' },
      ...{ reason: 'x', password: PASSWORD },
    });
    const token = tokenIn((await mailsTo('ana@exemplo.com')).at(-1));
    const guest = new Browser(app);
    expect(
      (await guest.post('/auth/password/not-me/preview', { token })).body,
    ).toMatchObject({
      kind: 'email-request',
      requestedBy: { name: 'A equipe da DaskClinic', clinicName: null },
    });
    expect(
      outcome(await guest.post('/auth/password/not-me', { token })),
    ).toMatch(/^20/);
    const link = tokenIn((await mailsTo('ana.nova@exemplo.com')).at(-1));
    expect(
      outcome(await guest.post('/auth/email-confirm', { token: link })),
    ).toBe('400 EMAIL_LINK_INVALID');
    expect(await bellOf(BRUNO)).toMatchObject([
      { link: `/plataforma/clinicas/${CLINIC}` },
    ]);
  });

  it('desliga o 2FA de alguém, com a senha e o motivo', async () => {
    const setup = await ana.post('/auth/two-factor/setup', {
      password: PASSWORD,
    });
    await ana.post('/auth/two-factor/enable', {
      code: totpCodeAt(setup.body.secret as string, Date.now()),
    });
    const [member] = (await detail()).members;
    expect(member.twoFactorEnabled).toBe(true);
    const path = `members/${member.id}/two-factor/disable`;
    const body = { identity: 'OTHER', reason: 'Perdeu', password: PASSWORD };
    expect((await act(path, body)).body).toMatchObject({
      members: [{ twoFactorEnabled: false }, {}],
      history: [
        { subjectName: 'Ana Lima', reason: 'Perdeu', byPlatform: true },
        {},
      ],
    });
    expect(outcome(await act(path, body))).toBe('409 TWO_FACTOR_NOT_ENABLED');
  });

  const newPrices = (extra: object = {}) =>
    bruno.post('/platform/prices', {
      ...{ baseMonthlyCents: 8990, seatMonthlyCents: 2490 },
      ...{ semiannualDiscountPct: 10, annualDiscountPct: 25 },
      ...{ newClinicsFrom: inDays(1), existingClinicsFrom: inDays(30) },
      ...extra,
    });

  it('marca o preço novo, avisa a clínica e cancela', async () => {
    expect(outcome(await newPrices({ existingClinicsFrom: inDays(29) }))).toBe(
      '400 VALIDATION_ERROR',
    );
    expect(outcome(await newPrices({ newClinicsFrom: inDays(-1) }))).toBe(
      '400 VALIDATION_ERROR',
    );
    const res = await newPrices();
    const view = res.body as unknown as PlatformPricesView;
    expect(view).toMatchObject({
      current: { number: 1, status: 'IN_FORCE' },
      change: { table: { number: 2, status: 'SCHEDULED' }, canCancel: true },
      canPrepare: false,
    });
    expect(outcome(await newPrices())).toBe('409 CONFLICT');
    expect((await mailsTo('ana@exemplo.com')).at(-1)?.text).toContain(
      `O preço vai mudar em ${br(inDays(30))}`,
    );
    expect(await bellOf(ANA)).toMatchObject([
      {
        body: 'O plano da Clínica Modelo, com 3 vagas, passa de R$ 125,70 para R$ 139,70 por mês. Até lá, nada muda.',
      },
    ]);
    expect((await detail()).priceChange).toMatchObject({
      ...{ tableNumber: 2, monthlyCents: 13970 },
    });
    const path = `/platform/prices/${view.change?.table.id}/cancel`;
    expect(outcome(await bruno.post(path, { password: 'Errada-1' }))).toBe(
      '400 INVALID_PASSWORD',
    );
    expect((await bruno.post(path, { password: PASSWORD })).body).toMatchObject(
      { change: null, canPrepare: true, history: [{ status: 'CANCELED' }, {}] },
    );
    expect((await bellOf(ANA)).at(-1)).toMatchObject({
      body: 'O plano da Clínica Modelo continua em R$ 125,70 por mês.',
    });
    expect((await detail()).priceChange).toBeNull();
    // A cancelada fica com o número dela.
    expect((await newPrices()).body).toMatchObject({
      change: { table: { number: 3 }, replaces: { number: 1 } },
    });
  });

  it('a clínica que nasce depois do aviso também espera 30 dias, e o preço troca', async () => {
    const { clinic } = await newClinic();
    await newPrices();
    await backgroundDone();
    await admin.query(
      `UPDATE "PriceTable" SET "existingClinicsFrom" = now() + interval '3 days' WHERE number = 2`,
    );
    expect(await rows(`SELECT "clinicId" FROM "PriceChange"`)).toEqual([
      { clinicId: CLINIC },
    ]);
    await acceptInvite(tokenIn((await mailsTo(SIMONE)).at(-1)));
    await backgroundDone();
    const [theirs] = await rows(
      `SELECT "appliesAt", "notifiedAt" FROM "PriceChange" WHERE "clinicId" = $1`,
      [clinic.id],
    );
    expect(localDate(theirs.appliesAt as Date, DEFAULT_TIME_ZONE)).toBe(
      inDays(30),
    );
    expect(theirs.notifiedAt).not.toBeNull();
    const changes = app.get(PriceChangesService);
    expect(await changes.apply(new Date())).toBe(0);
    expect(await changes.apply(new Date(Date.now() + 31 * DAY_MS))).toBe(2);
    expect(await detail()).toMatchObject({
      ...{ priceTableNumber: 2, monthlyCents: 13970, priceChange: null },
      history: [
        {
          ...{ action: 'clinic.price_changed', actorName: null },
          details: { from: 1, to: 2, fromCents: 12570, toCents: 13970 },
        },
        {},
      ],
    });
    expect(JSON.stringify((await detail(CLINIC, julia)).history)).not.toContain(
      '13970',
    );
  });

  it('publica, edita até a véspera e mostra quem aceitou', async () => {
    const version = {
      changeSummary: 'Mudou o prazo.',
      changeItems: [{ title: 'Prazo', text: 'Agora são 30 dias.' }],
      ...{ body: '## Prazo\n\nTexto dois', isProvisional: true },
      effectiveOn: inDays(1),
    };
    const path = '/platform/documents/TERMS_OF_USE/versions';
    for (const extra of [
      { effectiveOn: inDays(0) },
      { changeItems: [] },
      { body: '  ' },
    ]) {
      expect(outcome(await bruno.post(path, { ...version, ...extra }))).toBe(
        '400 VALIDATION_ERROR',
      );
    }
    const [terms] = (await bruno.post(path, version))
      .body as unknown as DocumentView[];
    expect(terms).toMatchObject({
      versions: [
        { version: 2, status: 'SCHEDULED', createdByName: 'Bruno' },
        { version: 1, status: 'IN_FORCE', acceptedPeople: 1 },
      ],
      totals: { people: 2, acceptedPeople: 1, clinics: 1, partialClinics: 1 },
    });
    expect(outcome(await bruno.post(path, version))).toBe('409 CONFLICT');
    const one = `/platform/documents/versions/${terms.versions[0].id}`;
    const edit = { ...version, body: 'Texto três' };
    expect(outcome(await bruno.patch(one, edit))).toBe('200');
    expect(
      (await bruno.get(one)).body as unknown as DocumentTextView,
    ).toMatchObject({
      ...{ body: 'Texto três', previousBody: 'Texto um' },
      updatedByName: 'Bruno',
    });
    expect(
      await rows(
        `SELECT changes FROM "PlatformAuditLog" WHERE action = 'legal.version_updated'`,
      ),
    ).toEqual([{ changes: { body: { from: version.body, to: edit.body } } }]);
    expect(
      outcome(await bruno.patch(`/platform/documents/versions/${TERMS}`, edit)),
    ).toBe('409 CONFLICT');
    const kinds = (kind: string) =>
      bruno.get(`/platform/documents/${kind}/acceptances`);
    expect(
      (await kinds('DATA_PROCESSING_AGREEMENT'))
        .body as unknown as AcceptancesView,
    ).toMatchObject({ clinics: [{ accepted: 1, total: 1, people: [{}] }] });
    expect((await kinds('TERMS_OF_USE')).body).toMatchObject({
      clinics: [{ holderName: 'Ana Lima', accepted: 1, total: 2 }],
    });
    expect(outcome(await kinds('OUTRO'))).toBe('400 VALIDATION_ERROR');
  });
});
