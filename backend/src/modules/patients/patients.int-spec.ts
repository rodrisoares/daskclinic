import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Client } from 'pg';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { AppModule } from '../../app.module';
import { runAsClinic, runAsSystem } from '../../common/context/request-context';
import { errorForLog } from '../../common/logging/error-for-log';
import { backgroundDone } from '../../common/utils/in-background';
import { DEFAULT_TIME_ZONE } from '../../common/utils/zoned-time';
import { PrismaService } from '../../prisma/prisma.service';
import { type Answer, Browser, outcome } from '../../test/auth/browser';
import { testAppRoleUrl } from '../../test/integration/test-database';
import {
  connectTestClient,
  inRollback,
  sqlState,
} from '../../test/integration/test-pg';
import { totpCodeAt } from '../auth/two-factor/totp';
import { EMAIL_PROVIDER } from '../email/email.service';
import { INITIAL_TAGS } from './initial-tags';
import { adultBornUntil, dateOf, todayIn } from './patient-dates';
import type {
  PatientsList,
  PatientSuggestion,
  PatientView,
  Tag,
} from './patient-view';

const PASSWORD = 'Senha-forte1';
const id = (n: number) => `0000000${n}-abcd-4000-8000-000000000000`;
const [CLINIC, OTHER, ANA, BIA, JULIA, PRICES, FER] = [1, 2, 3, 4, 5, 6, 7].map(
  id,
);
const [CPF_1, CPF_2, CPF_3] = ['31820495779', '40211833029', '25587011429'];
const PHONE = '11993204410';

/** Os pacientes no banco de teste, com o papel da API e o RLS. */
describe('pacientes no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  const memberOfAna = randomUUID();
  const today = todayIn(DEFAULT_TIME_ZONE);
  const born = (age: number) =>
    `${Number(today.slice(0, 4)) - age}-${today.slice(5, 7)}-01`;
  let admin: Client;
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let ana: Browser;
  /** Dona da outra clínica. */
  let bia: Browser;

  const rows = async (sql: string, values: unknown[] = []) =>
    (await admin.query<Record<string, unknown>>(sql, values)).rows;
  const clean = async () => {
    await backgroundDone();
    await admin.query(
      `TRUNCATE "User", "Session", "Clinic", "ClinicMember", "PriceTable",
                "Subscription", "SupportAccess", "SupportAccessView",
                "EmailLog", "PlatformAuditLog" CASCADE`,
    );
  };
  const enter = async (userId: string, ip: string) => {
    const browser = new Browser(app, ip);
    const res = await browser.login(`${userId}@exemplo.com`, PASSWORD);
    expect(outcome(res)).toBe('200');
    return browser;
  };
  const list = async (query = '', from = ana) => {
    const res = await from.get(`/patients${query}`);
    expect(outcome(res)).toBe('200');
    return res.body as unknown as PatientsList;
  };
  const names = async (query = '') =>
    (await list(query)).patients.map(({ name }) => name);
  const search = (text: string) => names(`?search=${encodeURIComponent(text)}`);
  const view = ({ body }: Answer) => body as unknown as PatientView;
  const post = (body: object, from = ana) =>
    from.post('/patients', { mode: 'FULL', phone: PHONE, ...body });
  const create = async (body: object) => {
    const res = await post(body);
    expect(outcome(res)).toBe('200');
    return view(res);
  };
  /** Direto no banco, para os casos com muitos pacientes. */
  let next = 0;
  const put = (
    name: string,
    data: Partial<Prisma.PatientUncheckedCreateInput> = {},
    clinicId = CLINIC,
  ) =>
    runAsClinic(clinicId, () => {
      next += 1;
      return prisma.patient.create({
        data: {
          ...{ clinicId, number: next, name, createdVia: 'FULL' },
          ...{ phone: `119${String(10_000_000 + next)}`, ...data },
        },
      });
    });
  const audits = () =>
    rows(
      `SELECT action, category, "clinicId", "patientId", "actorKind", changes,
              "personalChanges", details
         FROM "AuditLog" WHERE action LIKE 'patient%' ORDER BY "createdAt"`,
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
  });
  beforeEach(async () => {
    await clean();
    next = 0;
    const passwordHash = await hash(PASSWORD, 4);
    for (const [userId, name, role] of [
      [ANA, 'Ana Lima', null],
      [BIA, 'Bia Reis', null],
      [FER, 'Fernanda Lopes', null],
      [JULIA, 'Júlia Ramos', 'ATTENDANT'],
    ]) {
      await admin.query(
        `INSERT INTO "User" (id, name, email, "passwordHash", "platformRole", "updatedAt") VALUES ($1, $2, $3, $4, $5::"PlatformRole", now())`,
        [userId, name, `${String(userId)}@exemplo.com`, passwordHash, role],
      );
    }
    await admin.query(
      `INSERT INTO "PriceTable" (id, number, "baseMonthlyCents", "seatMonthlyCents", "semiannualDiscountPct", "annualDiscountPct", "validFrom") VALUES ($1, 1, 7990, 2290, 10, 25, now())`,
      [PRICES],
    );
    for (const [clinicId, slug] of [
      [CLINIC, 'modelo-pac'],
      [OTHER, 'outra-pac'],
    ]) {
      await admin.query(
        `INSERT INTO "Clinic" (id, name, slug, "updatedAt") VALUES ($1, $2, $2, now())`,
        [clinicId, slug],
      );
      await admin.query(
        `INSERT INTO "Subscription" (id, "clinicId", "priceTableId", status, cycle, seats, "updatedAt") VALUES ($1, $2, $3, 'ACTIVE', 'MONTHLY', 3, now())`,
        [randomUUID(), clinicId, PRICES],
      );
      for (const name of INITIAL_TAGS) {
        await admin.query(
          `INSERT INTO "PatientTag" (id, "clinicId", name, "updatedAt") VALUES ($1, $2, $3, now())`,
          [randomUUID(), clinicId, name],
        );
      }
    }
    for (const [memberId, clinicId, userId, role] of [
      [memberOfAna, CLINIC, ANA, 'OWNER'],
      [randomUUID(), OTHER, BIA, 'OWNER'],
      [randomUUID(), CLINIC, FER, 'RECEPTION'],
    ]) {
      await admin.query(
        `INSERT INTO "ClinicMember" (id, "clinicId", "userId", role, "isHolder", "updatedAt") VALUES ($1, $2, $3, $4::"ClinicRole", $5, now())`,
        [memberId, clinicId, userId, role, role === 'OWNER'],
      );
    }
    ana = await enter(ANA, '203.0.113.91');
    bia = await enter(BIA, '203.0.113.92');
  });

  it('grava o cadastro e a auditoria, cada clínica com os seus', async () => {
    const { tags } = await list();
    const made = await create({
      ...{ name: 'Juliana  Prado', cpf: '318.204.957-79', birthDate: born(34) },
      ...{ allergies: ['LATEX', 'LIDOCAINE'], notes: 'Um\r\nDois 💄' },
      ...{ origin: 'INSTAGRAM', tagIds: [tags[0].id], email: 'JU@x.com' },
    });
    expect(made).toMatchObject({
      ...{ name: 'Juliana Prado', cpf: CPF_1, age: 34, email: 'ju@x.com' },
      ...{ createdBy: 'Ana Lima', missing: [], notes: 'Um\nDois 💄' },
      health: { allergies: ['LIDOCAINE', 'LATEX'] },
    });
    const path = `/patients/${made.id}`;
    await ana.patch(path, { birthDate: born(35), noPromotions: true });
    await ana.post(`${path}/deactivate`);
    expect(await audits()).toMatchObject([
      {
        ...{ action: 'patient.created', category: 'patients' },
        ...{ clinicId: CLINIC, patientId: made.id, details: null },
        changes: { origin: { from: null, to: 'INSTAGRAM' } },
        personalChanges: { cpf: { from: null, to: CPF_1 } },
      },
      {
        ...{ action: 'patient.changed', changes: null },
        personalChanges: { birthDate: { from: born(34), to: born(35) } },
      },
      {
        ...{ action: 'patient.promotions_opted_out', personalChanges: null },
        changes: { noPromotions: { from: false, to: true } },
      },
      { action: 'patient.deactivated' },
    ]);

    // A outra clínica não vê, não muda, não liga e pode ter o mesmo CPF.
    expect((await list('?situation=ALL', bia)).patients).toEqual([]);
    expect(outcome(await bia.get(path))).toBe('404 NOT_FOUND');
    expect(outcome(await bia.patch(path, { name: 'X Y' }))).toBe(
      '404 NOT_FOUND',
    );
    expect(outcome(await bia.post(`${path}/reactivate`))).toBe('404 NOT_FOUND');
    const theirs = { name: 'Bia Souza', cpf: CPF_1 };
    for (const wrong of [
      { tagIds: [tags[0].id] },
      { origin: 'REFERRAL', referredByPatientId: made.id },
      {
        birthDate: born(10),
        guardian: {
          ...{ name: 'Rê', cpf: CPF_2, phone: PHONE },
          ...{ relationship: 'MOTHER', patientId: made.id },
        },
      },
    ]) {
      expect(outcome(await post({ ...theirs, ...wrong }, bia))).toBe(
        '400 VALIDATION_ERROR',
      );
    }
    expect(outcome(await post(theirs, bia))).toBe('200');
    expect(
      (await bia.post('/patients/check', { phone: PHONE, cpf: CPF_1 })).body,
    ).toMatchObject({
      ...{ phoneOwners: [{ name: 'Bia Souza' }] },
      cpfOwner: { name: 'Bia Souza' },
    });
    const suggested = await bia.get('/patients/suggestions?search=prado');
    expect(suggested.body.patients).toEqual([]);
    const removed = await bia.del(`/patient-tags/${tags[0].id}`);
    expect(outcome(removed)).toBe('404 NOT_FOUND');
    const count = (clinicId: string) =>
      runAsClinic(clinicId, () => prisma.patient.count());
    expect([await count(CLINIC), await count(OTHER)]).toEqual([1, 1]);
    expect(await runAsSystem(() => prisma.patient.count())).toBe(0);
  });

  it('guarda como foi o pedido, quem mudou as observações e as indicações', async () => {
    const made = await create({ name: 'Rosa Prado', phone: PHONE });
    const friend = await create({
      ...{ name: 'Nina Reis', phone: PHONE, origin: 'REFERRAL' },
      referredByPatientId: made.id,
    });
    const path = `/patients/${made.id}`;
    const res = await ana.patch(path, {
      ...{ noPromotions: true, promotionsVia: 'WHATSAPP', notes: 'De manhã' },
    });
    expect(view(res)).toMatchObject({
      promotions: { via: 'WHATSAPP' },
      notesEdited: { at: expect.any(String) as unknown },
      referrals: [{ id: friend.id, name: 'Nina Reis', isActive: true }],
    });
    expect((await audits()).at(-1)).toMatchObject({
      ...{ action: 'patient.promotions_opted_out' },
      details: { via: 'WHATSAPP' },
    });
  });

  it('pedidos ao mesmo tempo: o CPF fica com um só, e os números não se repetem', async () => {
    const sent = await Promise.all(
      [CPF_1, CPF_1, CPF_1, CPF_2].map((cpf, i) =>
        post({ name: `Pessoa ${i}`, cpf }),
      ),
    );
    expect(sent.map(outcome).sort()).toEqual([
      ...['200', '200', '409 CONFLICT', '409 CONFLICT'],
    ]);
    const refused = sent.find(({ status }) => status === 409);
    expect(refused?.body.error?.details.fields).toEqual({
      cpf: ['CPF já cadastrado.'],
    });
    await create({ name: 'Pessoa Nova' });
    expect(outcome(await post({ name: 'Da Outra' }, bia))).toBe('200');
    expect(
      await rows(
        `SELECT "clinicId", number FROM "Patient" ORDER BY "clinicId", number`,
      ),
    ).toEqual([
      ...[1, 2, 3].map((number) => ({ clinicId: CLINIC, number })),
      { clinicId: OTHER, number: 1 },
    ]);
    // Na edição, o CPF de outra pessoa, mesmo inativa, também é recusado.
    const { patients } = await list();
    const [owner] = patients.filter(({ cpf }) => cpf === CPF_1);
    const [free] = patients.filter(({ cpf }) => cpf === null);
    await ana.post(`/patients/${owner.id}/deactivate`);
    const taken = await ana.patch(`/patients/${free.id}`, { cpf: CPF_1 });
    expect(outcome(taken)).toBe('409 CONFLICT');
  });

  it('a busca não conta acento, e o % e o _ são texto comum', async () => {
    await put('Patrícia Lemos', { cpf: CPF_1, phone: '11998213340' });
    await put('Ana 100% Legal');
    await put('Bia_Souza Reis');
    const child = await put('Manuela Dias', {
      ...{ birthDate: dateOf(born(10)), phone: null },
    });
    await runAsClinic(CLINIC, () =>
      prisma.patientGuardian.create({
        data: {
          ...{ clinicId: CLINIC, patientId: child.id, name: 'Renata Dias' },
          ...{ cpf: CPF_2, phone: '11933457781', relationship: 'MOTHER' },
        },
      }),
    );
    expect(await search('PATRICIA  l')).toEqual(['Patrícia Lemos']);
    expect(await search('patrícia')).toEqual(['Patrícia Lemos']);
    expect(await search('%')).toEqual(['Ana 100% Legal']);
    expect(await search('_')).toEqual(['Bia_Souza Reis']);
    expect(await search("'; DROP TABLE x --")).toEqual([]);
    // Com 3 números, procura no CPF e no celular, também no do responsável.
    expect(await search('318.204')).toEqual(['Patrícia Lemos']);
    expect(await search('(11) 99821')).toEqual(['Patrícia Lemos']);
    expect(await search('93345-7781')).toEqual(['Manuela Dias']);
    expect(await search(CPF_2)).toEqual([]);
    expect(await search('10')).toEqual(['Ana 100% Legal']);

    const suggest = async (query: string) =>
      (await ana.get(`/patients/suggestions?${query}`)).body
        .patients as PatientSuggestion[];
    expect(await suggest('search=93345')).toEqual([
      {
        ...{ id: child.id, name: 'Manuela Dias', cpf: null, age: 10 },
        ...{ contactPhone: '11933457781', isActive: true },
      },
    ]);
    for (const short of ['', 'search=a', 'search=11']) {
      expect(await suggest(short)).toEqual([]);
    }
    expect(await suggest(`search=manu&exceptId=${child.id}`)).toEqual([]);
  });

  it('as sugestões: até 8, ativos primeiro, e só maiores quando se pede', async () => {
    const until = adultBornUntil(today);
    const dayAfter = new Date(`${until}T00:00:00Z`);
    dayAfter.setUTCDate(dayAfter.getUTCDate() + 1);
    await put('Pessoa 0', { isActive: false, deactivatedAt: new Date() });
    await put('Pessoa 1', { birthDate: dateOf(until) });
    await put('Pessoa 2', { birthDate: dayAfter });
    await put('Pessoa 3', {
      ...{ isActive: false, deactivatedAt: new Date() },
      birthDate: dateOf(born(40)),
    });
    for (let n = 4; n < 9; n += 1) await put(`Pessoa ${n}`);
    const suggest = async (query: string) =>
      (
        (await ana.get(`/patients/suggestions?search=pessoa${query}`)).body
          .patients as PatientSuggestion[]
      ).map(({ name }) => name.slice(-1));
    expect(await suggest('')).toEqual([...'12456780']);
    expect(await suggest('&adultsOnly=true')).toEqual(['1']);
  });

  it('ordena por todas as colunas, com os vazios no fim nas duas direções', async () => {
    const { tags } = await list();
    const tagId = (name: string) =>
      tags.find((tag) => tag.name === name)?.id as string;
    const at = (day: number) => new Date(Date.UTC(2026, 0, day));
    const bruna = await put('bruna Reis', {
      ...{ phone: '21900000000', cpf: CPF_2, birthDate: dateOf(born(30)) },
      ...{ origin: 'WALK_IN', createdAt: at(2) },
    });
    const alvaro = await put('Álvaro Dias', {
      ...{ phone: '11900000001', cpf: CPF_1, birthDate: dateOf(born(50)) },
      ...{ origin: 'ONLINE_BOOKING', createdAt: at(3) },
    });
    const caio = await put('Caio Lima', {
      ...{ phone: null, birthDate: dateOf(born(9)), origin: 'REFERRAL' },
      createdAt: at(1),
    });
    await put('Dora Melo', { phone: '31900000000', createdAt: at(4) });
    await runAsClinic(CLINIC, async () => {
      for (const [patientId, name] of [
        ...[
          [bruna.id, 'VIP'],
          [bruna.id, 'Corporal'],
        ],
        [alvaro.id, 'Pós-operatório'],
      ]) {
        await prisma.patientTagAssignment.create({
          data: { clinicId: CLINIC, patientId, tagId: tagId(name) },
        });
      }
    });
    const sorted = async (sort: string) => {
      const letters = async (direction: string) =>
        (await names(`?sort=${sort}&direction=${direction}`))
          .map((name) => name[0].replace('Á', 'A').toUpperCase())
          .join('');
      return [await letters('asc'), await letters('desc')];
    };
    expect(await sorted('name')).toEqual(['ABCD', 'DCBA']);
    expect(await sorted('phone')).toEqual(['ABDC', 'DBAC']);
    expect(await sorted('cpf')).toEqual(['ABCD', 'BACD']);
    // Do mais novo ao mais velho.
    expect(await sorted('age')).toEqual(['CBAD', 'ABCD']);
    // Agendamento online, Indicação, Passagem.
    expect(await sorted('origin')).toEqual(['ACBD', 'BCAD']);
    expect(await sorted('tags')).toEqual(['BACD', 'ABCD']);
    expect(await sorted('createdAt')).toEqual(['CBAD', 'DABC']);
    // Caio: CPF e responsável. Dora: CPF e data de nascimento.
    expect(await sorted('missing')).toEqual(['DCAB', 'CDAB']);

    // O celular do responsável é o de contato do menor, e entra na ordem.
    await runAsClinic(CLINIC, () =>
      prisma.patientGuardian.create({
        data: {
          ...{ clinicId: CLINIC, patientId: caio.id, name: 'Rê' },
          ...{ cpf: CPF_3, phone: '11900000000', relationship: 'MOTHER' },
        },
      }),
    );
    expect((await sorted('phone'))[0]).toBe('CABD');
    expect((await sorted('missing'))[0]).toBe('CDAB');
  });

  it('filtra, conta e pagina no banco', async () => {
    const month = Number(today.slice(5, 7));
    const otherMonth = `1990-${String((month % 12) + 1).padStart(2, '0')}-10`;
    const complete = { cpf: CPF_1, birthDate: dateOf(born(40)) };
    const { tags } = await list();
    const whole = await put('Ana Completa', { ...complete, origin: 'GOOGLE' });
    await put('Bia Muda', {
      ...{ cpf: CPF_2, birthDate: dateOf(born(20)) },
      ...{ noPromotions: true, noPromotionsAt: new Date() },
    });
    await put('Caio Menor', { cpf: CPF_3, birthDate: dateOf(born(5)) });
    await put('Davi Outro', { birthDate: dateOf(otherMonth) });
    await put('Edu Inativo', {
      ...{ isActive: false, deactivatedAt: new Date() },
      birthDate: dateOf(born(30)),
    });
    await ana.patch(`/patients/${whole.id}`, { tagIds: [tags[1].id] });

    const first = await list();
    expect(first).toMatchObject({
      ...{ month, page: 1, pageSize: 50, total: 4 },
      summary: { active: 4, inactive: 1, incomplete: 2, birthdays: 2 },
    });
    const day = `01/${today.slice(5, 7)}`;
    expect(first.patients.map(({ birthday }) => birthday)).toEqual([
      ...[day, null, day, null],
    ]);
    expect(first.patients[2]).toMatchObject({
      ...{ isMinor: true, missing: ['GUARDIAN'], contactPhone: '11910000003' },
    });
    expect(first.tags.map(({ patients }) => patients)).toEqual([0, 1, 0, 0, 0]);
    expect(await names('?situation=INACTIVE')).toEqual(['Edu Inativo']);
    expect(await names('?situation=ALL')).toHaveLength(5);
    expect(await names('?incomplete=true')).toEqual([
      ...['Caio Menor', 'Davi Outro'],
    ]);
    expect(await names('?birthdays=true')).toEqual([
      ...['Ana Completa', 'Caio Menor'],
    ]);
    expect(await names('?noPromotions=true')).toEqual(['Bia Muda']);
    expect(await names('?origin=GOOGLE')).toEqual(['Ana Completa']);
    expect(await names(`?tagId=${tags[1].id}`)).toEqual(['Ana Completa']);
    expect(await names(`?origin=GOOGLE&incomplete=true`)).toEqual([]);

    await runAsClinic(CLINIC, () =>
      prisma.patient.createMany({
        data: Array.from({ length: 60 }, (_, i) => ({
          ...{ clinicId: CLINIC, number: 100 + i, createdVia: 'QUICK' },
          name: `Zeca ${String(i).padStart(2, '0')}`,
          phone: `219${10_000_000 + i}`,
        })),
      }),
    );
    const last = await list('?page=99');
    expect(last).toMatchObject({ page: 2, total: 64 });
    expect(last.patients).toHaveLength(14);
    expect(last.patients.at(-1)?.name).toBe('Zeca 59');
    // Empatados no nome, as páginas não repetem nem pulam ninguém.
    await admin.query(`UPDATE "Patient" SET name = 'Igual Igual'`);
    const pages = [await list('?page=1'), await list('?page=2')];
    const ids = pages.flatMap(({ patients }) => patients.map((p) => p.id));
    expect(new Set(ids).size).toBe(64);
  });

  it('os possíveis duplicados: só ativos, e nunca o menor com o responsável', async () => {
    const same = { phone: '11987654321' };
    const mari = await put('Mariana Alves', same);
    const souza = await put('Mariana Souza', same);
    const birthDate = dateOf(born(30));
    const lia = await put('Lía Reis', { birthDate });
    await put('lia  reis', { birthDate });
    await put('Lia Reis', { birthDate: dateOf(born(31)) });
    const mother = await put('Renata Dias', { phone: '11933457781' });
    const child = await put('Manuela Dias', {
      ...{ phone: '11933457781', birthDate: dateOf(born(10)) },
    });
    await runAsClinic(CLINIC, () =>
      prisma.patientGuardian.create({
        data: {
          ...{ clinicId: CLINIC, patientId: child.id, name: 'Renata Dias' },
          ...{ cpf: CPF_2, phone: '11933457781', relationship: 'MOTHER' },
          guardianPatientId: mother.id,
        },
      }),
    );
    const found = await list();
    expect(found.summary.duplicates).toEqual({
      count: 2,
      first: {
        names: [expect.stringMatching(/^l/i), expect.stringMatching(/^l/i)],
        ...{ reason: 'NAME_AND_BIRTH', phone: null },
      },
    });
    const of = (patientId: string) =>
      found.patients.find((patient) => patient.id === patientId);
    expect(of(mari.id)?.duplicates).toEqual([
      { id: souza.id, name: 'Mariana Souza', reason: 'PHONE' },
    ]);
    expect(of(lia.id)?.duplicates).toMatchObject([
      { name: 'lia  reis', reason: 'NAME_AND_BIRTH' },
    ]);
    expect(of(child.id)).toMatchObject({
      ...{ duplicates: [], guardian: { patientId: mother.id } },
    });
    expect(of(mother.id)).toMatchObject({
      ...{ duplicates: [], guardianOf: ['Manuela Dias'] },
    });

    // Sem o vínculo, os dois voltam a contar.
    await admin.query(`UPDATE "PatientGuardian" SET "endedAt" = now()`);
    expect((await list()).summary.duplicates?.count).toBe(3);
    await ana.post(`/patients/${souza.id}/deactivate`);
    const { summary, patients } = await list();
    expect(summary.duplicates?.count).toBe(2);
    expect(patients.find((p) => p.id === mari.id)?.duplicates).toEqual([]);

    // Quem não junta cadastros não recebe o resumo.
    const fer = await enter(FER, '203.0.113.93');
    expect((await list('', fer)).summary.duplicates).toBeNull();
  });

  it('o responsável é trocado, encerrado e acompanha o cadastro dele', async () => {
    const mother = await create({
      ...{ name: 'Renata Dias', cpf: CPF_1, birthDate: born(44) },
    });
    const child = await create({
      ...{ name: 'Manuela Dias', phone: null, birthDate: born(16) },
      guardian: {
        ...{ name: 'Outro nome', cpf: CPF_2, phone: '11900000000' },
        ...{ relationship: 'MOTHER', patientId: mother.id },
      },
    });
    // O que vale é o cadastro de quem já é paciente.
    expect(child).toMatchObject({
      ...{ phone: null, contactPhone: PHONE },
      guardian: { name: 'Renata Dias', cpf: CPF_1, patientId: mother.id },
    });
    await ana.patch(`/patients/${mother.id}`, {
      ...{ name: 'Renata Dias Melo', phone: '11911112222' },
    });
    const path = `/patients/${child.id}`;
    expect(view(await ana.get(path))).toMatchObject({
      guardian: { name: 'Renata Dias Melo', phone: '11911112222' },
    });
    expect((await audits()).at(-1)).toMatchObject({
      ...{ patientId: child.id, details: { because: 'guardian_changed' } },
      personalChanges: { guardian: { from: { name: 'Renata Dias' } } },
    });
    const father = {
      ...{ name: 'João', cpf: CPF_3, phone: PHONE, relationship: 'FATHER' },
    };
    await ana.patch(path, { guardian: father });
    await ana.patch(path, { guardian: { ...father, name: 'João Dias' } });
    const guardians = () =>
      rows(
        `SELECT name, "endedAt" IS NULL AS current FROM "PatientGuardian" ORDER BY "createdAt"`,
      );
    expect(await guardians()).toEqual([
      { name: 'Renata Dias Melo', current: false },
      { name: 'João Dias', current: true },
    ]);
    const adult = await ana.patch(path, { birthDate: born(20), phone: PHONE });
    expect(view(adult)).toMatchObject({ isMinor: false, guardian: null });
    expect((await guardians()).map(({ current }) => current)).toEqual([
      ...[false, false],
    ]);
  });

  it('as etiquetas: nome único sem acento, e apagar tira de todos', async () => {
    const make = (name: string) => ana.post('/patient-tags', { name });
    const made = await make('  Laser   CO2 ');
    const { tag, tags } = made.body as unknown as {
      tag: { id: string; name: string };
      tags: Tag[];
    };
    expect(tag.name).toBe('Laser CO2');
    expect(tags).toHaveLength(6);
    const sent = await Promise.all(['Área', 'area', 'ÁREA'].map(make));
    expect(sent.map(outcome).sort()).toEqual([
      ...['200', '409 NAME_TAKEN', '409 NAME_TAKEN'],
    ]);
    const patient = await create({ name: 'Ana Reis', tagIds: [tag.id] });
    const removed = await ana.del(`/patient-tags/${tag.id}`);
    expect(outcome(removed)).toBe('200');
    expect(view(await ana.get(`/patients/${patient.id}`)).tags).toEqual([]);
    expect((await audits()).at(-1)).toMatchObject({
      ...{ action: 'patient_tag.deleted', patientId: null },
      details: { name: 'Laser CO2', patients: 1 },
    });
  });

  it('o suporte vê o cadastro sem a saúde, e não a grava', async () => {
    const made = await create({
      ...{ name: 'Juliana Prado', allergies: ['LATEX'] },
      contraindications: ['DIABETES'],
    });
    const julia = await enter(JULIA, '203.0.113.94');
    const setup = await julia.post('/auth/two-factor/setup', {});
    await julia.post('/auth/two-factor/enable', {
      code: totpCodeAt(setup.body.secret as string, Date.now()),
    });
    await julia.post(`/platform/clinics/${CLINIC}/support-access`, {
      ...{ memberId: memberOfAna, password: PASSWORD },
      reason: 'a lista não abre',
    });
    const seen = await julia.get('/patients');
    expect(seen.body.patients).toMatchObject([
      { name: 'Juliana Prado', health: null },
    ]);
    const path = `/patients/${made.id}`;
    const whole = await julia.get(path);
    expect(view(whole)).toMatchObject({ phone: PHONE, health: null });
    for (const { body } of [seen, whole]) {
      expect(JSON.stringify(body)).not.toMatch(/LATEX|DIABETES/);
    }
    const change = (body: object) => julia.patch(path, body);
    expect(outcome(await change({ name: 'Ju Prado' }))).toBe(
      '403 SUPPORT_READ_ONLY',
    );
    await julia.post('/support-access/unlock', { password: PASSWORD });
    expect(outcome(await change({ allergies: [] }))).toBe('403 SUPPORT_CLOSED');
    expect(view(await change({ name: 'Ju Prado' })).name).toBe('Ju Prado');
    expect((await audits()).at(-1)).toMatchObject({ actorKind: 'SUPPORT' });
    expect(view(await ana.get(path)).health).toMatchObject({
      ...{ allergies: ['LATEX'], contraindications: ['DIABETES'] },
    });
    // Na auditoria da plataforma, nada do paciente além do id.
    const [platform] = await rows(
      `SELECT changes, details FROM "PlatformAuditLog" WHERE action = 'patient.changed'`,
    );
    expect(JSON.stringify(platform)).not.toContain('Prado');
  });

  it('a falha do banco chega ao log sem o nome nem o CPF', async () => {
    await put('Juliana Prado', { cpf: CPF_1 });
    const failures = await Promise.all(
      [
        put('Juliana Repetida', { cpf: CPF_1 }),
        put('Juliana Sem Celular', { phone: null }),
        runAsClinic(CLINIC, () =>
          prisma.$transaction(
            (tx) =>
              tx.$executeRaw`UPDATE "Patient" SET phone = ${CPF_1} WHERE name = ${'Juliana Prado'}`,
          ),
        ),
      ].map((attempt) =>
        attempt.then(
          () => null,
          (err: unknown) => errorForLog(err),
        ),
      ),
    );
    for (const logged of failures) {
      expect(logged).not.toBeNull();
      expect(JSON.stringify(logged)).not.toMatch(/Juliana|31820495779/);
    }
  });

  describe('o banco também confere', () => {
    const VALID = {
      ...{ id: id(9), clinicId: CLINIC, number: 1, name: 'X Y' },
      ...{ phone: PHONE, createdVia: 'FULL', updatedAt: new Date() },
    };
    /** O código do erro ao gravar, ou "ok". Nada fica no banco. */
    const attempt = (
      changes: object,
      table = 'Patient',
      base: object = VALID,
    ) => inRollback(admin, () => insert(table, { ...base, ...changes }));
    const insert = (table: string, row: object) => {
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
    };
    const CHECK = '23514';
    const now = new Date();

    const ACCEPTED: object[] = [
      ...[{}, { phone: null, birthDate: '2020-01-01' }, { cpf: CPF_1 }],
      ...[{ birthDate: '1900-01-01' }, { zipCode: '01310100' }],
      { origin: 'REFERRAL', referredByName: 'Ana' },
      { allergies: ['NONE_KNOWN'] },
      { allergies: ['LATEX'], otherAllergies: 'camarão' },
      { noPromotions: true, noPromotionsAt: now },
      { noPromotions: true, noPromotionsAt: now, noPromotionsVia: 'PHONE' },
      { notesEditedAt: now },
      { isActive: false, deactivatedAt: now },
    ];

    const REFUSED: object[] = [
      ...[{ name: ' ' }, { number: 0 }, { phone: null }, { cpf: '123' }],
      ...[{ phone: '1133334444' }, { zipCode: '1' }, { notes: ' ' }],
      ...[{ birthDate: '1899-12-31' }, { referredByName: 'Ana' }],
      { origin: 'GOOGLE', referredByName: 'Ana' },
      { origin: 'REFERRAL', referredByPatientId: VALID.id },
      ...[{ allergies: ['X'] }, { contraindications: ['X'] }],
      { allergies: ['NONE_KNOWN', 'LATEX'] },
      { allergies: ['NONE_KNOWN'], otherAllergies: 'camarão' },
      ...[{ noPromotions: true }, { noPromotionsAt: now }],
      ...[{ noPromotionsVia: 'PHONE' }, { notesEditedById: VALID.id }],
      ...[{ isActive: false }, { deactivatedAt: now }],
    ];

    it('os formatos e o que anda junto', async () => {
      for (const changes of ACCEPTED) {
        expect([changes, await attempt(changes)]).toEqual([changes, 'ok']);
      }
      for (const changes of REFUSED) {
        expect([changes, await attempt(changes)]).toEqual([changes, CHECK]);
      }
    });

    it('o CPF e o número se repetem só em outra clínica, e há um responsável por vez', async () => {
      const guardian = (n: number, changes: object = {}) => ({
        ...{ id: randomUUID(), clinicId: CLINIC, patientId: VALID.id },
        ...{ name: `R${n}`, cpf: CPF_2, phone: PHONE, updatedAt: now },
        ...{ relationship: 'OTHER', ...changes },
      });
      const second = { ...VALID, id: id(8), cpf: CPF_1 };
      const base = { ...VALID, cpf: CPF_1 };
      const pair = (table: string, a: object, b: object) =>
        inRollback(admin, async () => {
          await insert('Patient', base);
          expect(await insert(table, a)).toBe('ok');
          return insert(table, b);
        });
      const third = { ...VALID, id: id(8), number: 3 };
      expect(await pair('Patient', third, { ...second, number: 2 })).toBe(
        '23505',
      );
      expect(await pair('Patient', { ...second, clinicId: OTHER }, third)).toBe(
        '23505',
      );
      expect(await pair('PatientGuardian', guardian(1), guardian(2))).toBe(
        '23505',
      );
      expect(
        await pair(
          ...(['PatientGuardian', guardian(1, { endedAt: now })] as const),
          guardian(2),
        ),
      ).toBe('ok');
      // De outra clínica, a chave não deixa.
      expect(
        await inRollback(admin, async () => {
          await insert('Patient', base);
          return insert('PatientGuardian', guardian(1, { clinicId: OTHER }));
        }),
      ).toBe('23503');
    });
  });

  it('a migration dá as 5 etiquetas às clínicas que já existem', async () => {
    const sql = readFileSync(
      resolve(
        ...[__dirname, '../../prisma/migrations'],
        '20270103120000_patients/migration.sql',
      ),
      'utf8',
    );
    const start = sql.indexOf('INSERT INTO "PatientTag"');
    const statement = sql.slice(start, sql.indexOf(';', start));
    await inRollback(admin, async () => {
      await admin.query('DELETE FROM "PatientTag"');
      await admin.query(statement);
      for (const clinicId of [CLINIC, OTHER]) {
        const made = await rows(
          `SELECT name FROM "PatientTag" WHERE "clinicId" = $1`,
          [clinicId],
        );
        expect(made.map(({ name }) => name).sort()).toEqual(
          [...INITIAL_TAGS].sort(),
        );
      }
    });
  });
});
