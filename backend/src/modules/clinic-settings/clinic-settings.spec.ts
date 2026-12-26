import { Prisma } from '@prisma/client';
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import {
  advance,
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { type Answer, Browser, outcome } from '../../test/auth/browser';
import { png } from '../../test/images';
import { uploadsRoot } from '../storage/uploads-root';
import type { ClinicHoursView } from './hours.service';

const DAY = 24 * 60 * 60_000;
const GB = 1024 ** 3;
const TODAY = '2026-12-22';
const CNPJ = '11222333000181';

let t: AuthApp;
let ana: Browser;
let clinic: { id: string; name: string };
let other: { id: string };
let plan: Record<string, unknown>;
let christmas: string;
let ips = 0;

const enter = async (role?: 'RECEPTION' | 'PROFESSIONAL') => {
  const person = t.person();
  t.join(person.id, clinic.id, role);
  ips += 1;
  const browser = new Browser(t.app, `198.51.100.${ips}`);
  await browser.login(person.email, PASSWORD);
  return browser;
};
/** A sessão venceu com o relógio adiantado. */
const again = () =>
  ana.login(t.prisma.user.rows.at(-1)?.email as string, PASSWORD);
const path = (rest: string) => `/clinic-settings/${rest}`;
const save = (body: object, from = ana) => from.patch(path('profile'), body);
const saveHours = (body: object) => ana.patch(path('hours'), body);
const hours = ({ body }: Answer) => body as unknown as ClinicHoursView;
const row = () =>
  t.prisma.clinic.rows.find(({ id }) => id === clinic.id) as Record<
    string,
    unknown
  >;
const audits = () =>
  t.prisma.auditLog.rows.filter(({ action }) =>
    String(action).startsWith('clinic.'),
  );
const lastChanges = () => audits().at(-1)?.changes;
const fieldsOf = ({ body }: Answer) =>
  Object.keys(body.error?.details.fields ?? {});
const date = (day: string) => new Date(`${day}T00:00:00.000Z`);

beforeEach(async () => {
  freezeClock();
  ips = 0;
  t = await createAuthApp();
  clinic = t.clinic('Clínica Modelo');
  Object.assign(row(), { slug: 'clinica-modelo' });
  other = t.clinic('Outra');
  Object.assign(t.prisma.clinic.rows.at(-1) as object, { slug: 'outra' });
  plan = t.prisma.subscription.put({
    ...{ clinicId: clinic.id, status: 'ACTIVE', cycle: 'MONTHLY', seats: 1 },
    ...{ trialEndsAt: null, pastDueSince: null },
  });
  for (const weekday of [1, 2, 3, 4, 5]) {
    t.prisma.businessHours.put({
      ...{ clinicId: clinic.id, weekday },
      ...{ opensAt: '08:00', closesAt: '18:00' },
    });
  }
  const holiday = (day: string, name: string) =>
    t.prisma.nationalHoliday.put({ date: date(day), name }).id as string;
  holiday('2026-11-15', 'Proclamação da República');
  christmas = holiday('2026-12-25', 'Natal');
  holiday('2027-12-25', 'Natal');
  holiday('2028-01-01', 'Confraternização Universal');
  ana = await enter();
}, 20_000);
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
  await rm(join(uploadsRoot(), 'clinics', clinic.id), {
    recursive: true,
    force: true,
  });
});

describe('quem entra', () => {
  it('só donos', async () => {
    for (const role of ['RECEPTION', 'PROFESSIONAL'] as const) {
      const browser = await enter(role);
      for (const rest of ['profile', 'hours', 'parameters', 'logo']) {
        expect(outcome(await browser.get(path(rest)))).toBe('403 FORBIDDEN');
      }
      expect(outcome(await save({ name: 'X' }, browser))).toBe('403 FORBIDDEN');
    }
  });

  it('em somente leitura, vê tudo e não grava nada', async () => {
    Object.assign(plan, {
      ...{ status: 'READ_ONLY', readOnlyReason: 'TRIAL_ENDED' },
      readOnlySince: new Date(),
    });
    for (const rest of ['profile', 'hours', 'parameters']) {
      expect(outcome(await ana.get(path(rest)))).toBe('200');
    }
    const writes = [
      ...[save({ name: 'X' }), saveHours({})],
      ana.patch(path('parameters'), { arrivalAlertMinutes: 20 }),
      ...[ana.upload(path('logo'), png()), ana.del(path('logo'))],
    ];
    for (const res of await Promise.all(writes)) {
      expect(outcome(res)).toMatch(/READ_ONLY/);
    }
  });
});

describe('dados da clínica', () => {
  it('uma clínica nova vem com o que ainda falta em branco', async () => {
    expect((await ana.get(path('profile'))).body).toEqual({
      ...{ name: 'Clínica Modelo', type: null, documentType: null },
      ...{ document: null, brandColor: '#1976D2', phone: null },
      ...{ instagram: null },
      ...{ postalCode: null, street: null, number: null, complement: null },
      ...{ district: null, city: null, state: null },
      ...{ timezone: 'America/Sao_Paulo', slug: 'clinica-modelo' },
      ...{ slugChange: { left: 3, nextAt: null }, logo: null },
    });
  });

  it('grava só o que veio, sem máscara, com o antes e o depois', async () => {
    const res = await save({
      ...{ name: '  Clínica   Nova ', phone: '(11) 91234-5678' },
      ...{ documentType: 'CNPJ', document: '11.222.333/0001-81' },
      ...{ postalCode: '01015-000', brandColor: '#ab12cd', state: 'sp' },
      complement: '   ',
    });
    expect(res.body).toMatchObject({
      ...{ name: 'Clínica Nova', phone: '11912345678', document: CNPJ },
      ...{ postalCode: '01015000', brandColor: '#AB12CD', state: 'SP' },
      ...{ complement: null, city: null },
    });
    expect(audits()).toHaveLength(1);
    expect(audits()[0]).toMatchObject({
      ...{ action: 'clinic.profile_changed', category: 'clinic' },
      changes: {
        name: { from: 'Clínica Modelo', to: 'Clínica Nova' },
        document: { from: null, to: CNPJ },
      },
    });
    // O complemento seguiu vazio.
    expect(lastChanges()).not.toHaveProperty('complement');
  });

  it('salvar sem mudança de verdade não registra nada', async () => {
    await save({ name: 'Clínica Modelo', phone: '' });
    await save({});
    expect(audits()).toEqual([]);
  });

  it('o CPF não vai inteiro para a auditoria', async () => {
    await save({ documentType: 'CPF', document: '529.982.247-25' });
    expect(row().document).toBe('52998224725');
    expect(JSON.stringify(audits())).not.toContain('52998224725');
    await save({ documentType: null, document: null });
    expect(lastChanges()).toMatchObject({
      document: { from: '***.982.247-**', to: null },
    });
  });

  it.each<[string, object]>([
    ['document', { documentType: 'CNPJ', document: '11222333000180' }],
    ['document', { documentType: 'CNPJ' }],
    ['document', { document: CNPJ }],
    ['document', { document: null }],
    ['document', { documentType: 'CPF', document: null }],
    ['name', { name: '  ' }],
    ['name', { name: null }],
    ['phone', { phone: '1234' }],
    ['postalCode', { postalCode: '123' }],
    ['state', { state: 'XX' }],
    ['timezone', { timezone: 'Europe/Lisbon' }],
    ['brandColor', { brandColor: 'red' }],
    ['type', { type: 'BARBER' }],
    ['slug', { slug: null }],
    ['slug', { slug: 'Com Espaço' }],
    ['slug', { slug: 'ab' }],
    ['slug', { slug: 'a'.repeat(41) }],
  ])('recusa %s: %j', async (field, body) => {
    const res = await save(body);
    expect(outcome(res)).toBe('400 VALIDATION_ERROR');
    expect(fieldsOf(res)).toContain(field);
    expect(audits()).toEqual([]);
  });

  it('um valor que não é texto é recusado, e não derruba a API', async () => {
    const fields = [
      ...['name', 'type', 'documentType', 'document', 'brandColor', 'phone'],
      ...['postalCode', 'street', 'number', 'complement', 'district', 'city'],
      ...['state', 'timezone', 'slug'],
    ];
    const res = await save(Object.fromEntries(fields.map((f) => [f, 7])));
    expect(outcome(res)).toBe('400 VALIDATION_ERROR');
    expect(fieldsOf(res).sort()).toEqual([...fields].sort());
  });

  it('o documento que já estava gravado não é conferido de novo', async () => {
    const old = { documentType: 'CNPJ', document: '00000000000100' };
    Object.assign(row(), old);
    expect(outcome(await save({ ...old, name: 'Outro nome' }))).toBe('200');
  });
});

describe('nome no link', () => {
  const check = async (slug: string) => {
    const res = await ana.get(path(`slug-check?slug=${slug}`));
    return res.body.status ?? outcome(res);
  };

  it('diz se o nome é o de hoje, se está livre ou se é de outra', async () => {
    expect(await check('clinica-modelo')).toBe('CURRENT');
    expect(await check('nome-livre')).toBe('FREE');
    expect(await check('outra')).toBe('TAKEN');
    expect(await check('entrar')).toBe('TAKEN');
    expect(await check('ab')).toBe('400 VALIDATION_ERROR');
    expect(await check('-x-')).toBe('400 VALIDATION_ERROR');
  });

  it('o nome antigo fica reservado por 90 dias para a própria clínica', async () => {
    await save({ slug: 'nova' });
    expect(await check('clinica-modelo')).toBe('FREE');
    // De outra clínica, reservado, é como se fosse dela.
    t.prisma.clinicSlugChange.put({
      ...{ clinicId: other.id, fromSlug: 'antiga', toSlug: 'outra' },
      reservedUntil: new Date(Date.now() + 90 * DAY),
    });
    expect(await check('antiga')).toBe('TAKEN');
    expect(outcome(await save({ slug: 'antiga' }))).toBe('409 SLUG_TAKEN');
    advance(90 * DAY);
    await again();
    expect(outcome(await save({ slug: 'antiga' }))).toBe('200');
  });

  it('recusa o de outra clínica e o do sistema, sem gastar uma troca', async () => {
    for (const slug of ['outra', 'entrar']) {
      expect(outcome(await save({ slug }))).toBe('409 SLUG_TAKEN');
    }
    expect((await ana.get(path('profile'))).body.slugChange).toEqual({
      ...{ left: 3, nextAt: null },
    });
  });

  it('são 3 trocas em 90 dias, e a volta também conta', async () => {
    const first = new Date(Date.now() + 90 * DAY).toISOString();
    for (const slug of ['nova', 'clinica-modelo', 'outra-vez']) {
      expect(outcome(await save({ slug }))).toBe('200');
      advance(1000);
    }
    const res = await save({ slug: 'mais-uma' });
    expect(outcome(res)).toBe('409 SLUG_CHANGE_LIMIT');
    expect(res.body.error?.details).toEqual({ nextAt: first });
    expect((await ana.get(path('profile'))).body.slugChange).toEqual({
      ...{ left: 0, nextAt: first },
    });
    // O resto dos dados segue mudando.
    expect(outcome(await save({ slug: 'outra-vez', city: 'Bauru' }))).toBe(
      '200',
    );
  });

  it('se outra clínica pegar o nome no mesmo instante, a resposta é a mesma', async () => {
    jest.spyOn(t.prisma.clinic, 'updateMany').mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('repetido', {
        ...{ code: 'P2002', clientVersion: '7' },
      }),
    );
    expect([
      outcome(await save({ slug: 'nova' })),
      outcome(await save({ city: 'Bauru' })),
    ]).toEqual(['409 SLUG_TAKEN', '200']);
  });
});

it('o CEP passa pela nossa API, e só com 8 números', async () => {
  const fetchMock = jest
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(new Error('fora do ar'));
  expect((await ana.get(path('postal-code/01015000'))).body).toEqual({
    status: 'UNAVAILABLE',
  });
  expect((await ana.get(path('postal-code/0101500a'))).status).toBe(400);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fetchMock.mockRestore();
});

describe('logo', () => {
  const used = () => Number(row().storageUsedBytes ?? 0);
  const version = ({ body }: Answer) =>
    (body.logo as { version: string } | null)?.version;
  const file = (v?: string) =>
    join(uploadsRoot(), 'clinics', clinic.id, `${v}.png`);

  it('envia, mostra, troca e tira, com o espaço usado certo', async () => {
    expect(outcome(await ana.get(path('logo')))).toBe('404 NOT_FOUND');
    const first = version(await ana.upload(path('logo'), png(100)));
    expect(used()).toBe(100);
    const shown = await ana.get(path(`logo?v=${first}`));
    expect(shown.bytes).toEqual(png(100));
    expect(shown.headers['cache-control']).toMatch(/immutable/);

    const second = version(await ana.upload(path('logo'), png(60)));
    expect(used()).toBe(60);
    expect([existsSync(file(first)), existsSync(file(second))]).toEqual([
      ...[false, true],
    ]);

    const removed = await ana.del(path('logo'));
    expect(removed.body.logo).toBeNull();
    expect(used()).toBe(0);
    expect(existsSync(file(second))).toBe(false);
    await ana.del(path('logo'));
    expect(audits().map(({ action }) => action)).toEqual([
      ...['clinic.logo_changed', 'clinic.logo_changed', 'clinic.logo_removed'],
    ]);
  });

  it('com a cota cheia não entra, e nada fica no disco', async () => {
    row().storageUsedBytes = BigInt(2 * GB - 100);
    expect(outcome(await ana.upload(path('logo'), png(101)))).toBe(
      '409 STORAGE_FULL',
    );
    expect(t.prisma.storedFile.rows).toEqual([]);
    expect(outcome(await ana.upload(path('logo'), png(100)))).toBe('200');
    // O antigo libera o lugar dele.
    expect(outcome(await ana.upload(path('logo'), png(90)))).toBe('200');
    // Com mais uma vaga, cabe mais.
    plan.seats = 2;
    expect(outcome(await ana.upload(path('logo'), png(5000)))).toBe('200');
  });

  it('aceita até 2 MB', async () => {
    const max = 2 * 1024 * 1024;
    expect(outcome(await ana.upload(path('logo'), png(max)))).toBe('200');
    expect(outcome(await ana.upload(path('logo'), png(max + 1)))).toBe(
      '413 FILE_TOO_LARGE',
    );
  });
});

describe('horários', () => {
  const day = (weekday: number, ...periods: [string, string][]) => ({
    weekday,
    periods: periods.map(([opensAt, closesAt]) => ({ opensAt, closesAt })),
  });

  it('mostra os 7 dias e os feriados até o fim do ano que vem', async () => {
    const view = hours(await ana.get(path('hours')));
    expect(view).toMatchObject({
      ...{ today: TODAY, localHolidays: [], recesses: [] },
      nationalHolidays: [
        { id: christmas, date: '2026-12-25', name: 'Natal', isClosed: true },
        { date: '2027-12-25' },
      ],
    });
    expect(view.nationalHolidays).toHaveLength(2);
    expect(view.week.map(({ weekday }) => weekday)).toEqual([
      ...[1, 2, 3, 4, 5, 6, 7],
    ]);
    expect(view.week[0]).toEqual(day(1, ['08:00', '18:00']));
    expect(view.week[6]).toEqual(day(7));
  });

  it('o hoje é o do fuso da clínica', async () => {
    row().timezone = 'America/Noronha';
    jest.setSystemTime(new Date('2026-12-23T02:30:00Z'));
    await again();
    expect(hours(await ana.get(path('hours'))).today).toBe('2026-12-23');
    row().timezone = 'America/Rio_Branco';
    expect(hours(await ana.get(path('hours'))).today).toBe(TODAY);
  });

  it('grava só os dias que mudaram, na ordem das horas', async () => {
    const res = await saveHours({
      week: [
        day(1, ['08:00', '18:00']),
        day(2, ['14:00', '19:00'], ['08:00', '12:00']),
        day(3),
      ],
    });
    expect(hours(res).week.slice(0, 3)).toEqual([
      day(1, ['08:00', '18:00']),
      day(2, ['08:00', '12:00'], ['14:00', '19:00']),
      day(3),
    ]);
    expect(lastChanges()).toEqual({
      week: {
        2: { from: ['08:00-18:00'], to: ['08:00-12:00', '14:00-19:00'] },
        3: { from: ['08:00-18:00'], to: [] },
      },
    });
  });

  it.each<[string, object]>([
    ['fim antes do começo', { week: [day(1, ['18:00', '08:00'])] }],
    ['fim igual ao começo', { week: [day(1, ['08:00', '08:00'])] }],
    [
      'períodos que se cruzam',
      { week: [day(1, ['08:00', '13:00'], ['12:00', '18:00'])] },
    ],
    [
      'três períodos',
      {
        week: [
          day(1, ['08:00', '09:00'], ['10:00', '11:00'], ['12:00', '13:00']),
        ],
      },
    ],
    ['o mesmo dia duas vezes', { week: [day(1), day(1)] }],
    ['hora que não existe', { week: [day(1, ['08:00', '24:00'])] }],
    ['dia que não existe', { week: [day(8)] }],
    [
      'data que não é texto',
      { addLocalHolidays: [{ date: 7, name: 'X', scope: 'STATE' }] },
    ],
    [
      'mês que não existe',
      { addLocalHolidays: [{ date: '2027-13-01', name: 'X', scope: 'STATE' }] },
    ],
    [
      'data que não existe',
      { addLocalHolidays: [{ date: '2027-02-30', name: 'X', scope: 'STATE' }] },
    ],
    [
      'feriado sem nome',
      { addLocalHolidays: [{ date: '2027-02-01', name: ' ', scope: 'STATE' }] },
    ],
    [
      'recesso que termina antes',
      {
        addRecesses: [
          { startDate: '2027-01-10', endDate: '2027-01-09', name: '' },
        ],
      },
    ],
    [
      'feriado fora da lista',
      {
        nationalHolidays: [
          { id: '00000000-0000-4000-8000-000000000000', isClosed: false },
        ],
      },
    ],
  ])('recusa %s', async (_name, body) => {
    expect(outcome(await saveHours(body))).toBe('400 VALIDATION_ERROR');
    expect(audits()).toEqual([]);
  });

  it('abre num feriado nacional e volta a fechar', async () => {
    const decide = (isClosed: boolean) =>
      saveHours({ nationalHolidays: [{ id: christmas, isClosed }] });
    expect(hours(await decide(false)).nationalHolidays[0].isClosed).toBe(false);
    expect(lastChanges()).toEqual({
      nationalHolidays: [
        { date: '2026-12-25', name: 'Natal', from: true, to: false },
      ],
    });
    await decide(false);
    expect(audits()).toHaveLength(1);
    expect(hours(await decide(true)).nationalHolidays[0].isClosed).toBe(true);
    expect(t.prisma.clinicClosure.rows).toEqual([]);
  });

  it('um feriado que passou não muda mais', async () => {
    advance(4 * DAY);
    await again();
    expect(
      outcome(
        await saveHours({
          nationalHolidays: [{ id: christmas, isClosed: false }],
        }),
      ),
    ).toBe('400 PAST_DATE');
  });

  it('cadastra feriado local e recesso, de hoje em diante', async () => {
    const res = hours(
      await saveHours({
        addLocalHolidays: [
          { date: TODAY, name: ' Aniversário  da cidade', scope: 'MUNICIPAL' },
        ],
        addRecesses: [
          { startDate: '2026-12-28', endDate: '2027-01-03', name: ' ' },
        ],
      }),
    );
    expect(res.localHolidays).toMatchObject([
      { date: TODAY, name: 'Aniversário da cidade', scope: 'MUNICIPAL' },
    ]);
    expect(res.recesses).toMatchObject([
      { startDate: '2026-12-28', endDate: '2027-01-03', name: 'Recesso' },
    ]);
    const past = '2026-12-21';
    for (const body of [
      { addLocalHolidays: [{ date: past, name: 'X', scope: 'STATE' }] },
      { addRecesses: [{ startDate: past, endDate: TODAY, name: '' }] },
    ]) {
      expect(outcome(await saveHours(body))).toBe('400 PAST_DATE');
    }
  });

  it('o mesmo pedido mandado duas vezes não cria dois', async () => {
    const body = {
      addRecesses: [
        { startDate: '2026-12-28', endDate: '2026-12-30', name: 'Reforma' },
      ],
    };
    await saveHours(body);
    expect(hours(await saveHours(body)).recesses).toHaveLength(1);
    expect(audits()).toHaveLength(1);
  });

  it('recusa um dia que já tem feriado, ou recesso, e aceita depois de tirar', async () => {
    const recess = (startDate: string, endDate: string) => ({
      addRecesses: [{ startDate, endDate, name: 'R' }],
    });
    const holiday = (day: string, name = 'H') => ({
      addLocalHolidays: [{ date: day, name, scope: 'STATE' }],
    });
    // O recesso pode passar pelo Natal.
    const first = hours(
      await saveHours({
        ...recess('2026-12-24', '2027-01-03'),
        ...holiday('2027-01-25'),
      }),
    );
    for (const body of [
      recess('2027-01-03', '2027-01-10'),
      recess('2026-12-28', '2026-12-28'),
      holiday('2027-01-25', 'Outro'),
      holiday('2026-12-25'),
    ]) {
      expect(outcome(await saveHours(body))).toBe('409 DATE_TAKEN');
    }
    const swapped = await saveHours({
      removeClosureIds: [first.recesses[0].id],
      ...recess('2026-12-28', '2027-01-04'),
    });
    expect(hours(swapped).recesses).toMatchObject([{ endDate: '2027-01-04' }]);
  });

  it('o recesso em andamento segue na lista, e o que acabou fica só no banco', async () => {
    const put = (startDate: string, endDate: string) =>
      t.prisma.clinicClosure.put({
        ...{ clinicId: clinic.id, kind: 'RECESS', name: 'Recesso' },
        ...{ startDate: date(startDate), endDate: date(endDate) },
      }).id as string;
    const ongoing = put('2026-12-20', TODAY);
    const over = put('2026-12-10', '2026-12-21');
    expect(hours(await ana.get(path('hours'))).recesses).toMatchObject([
      { id: ongoing },
    ]);
    const res = await saveHours({ removeClosureIds: [ongoing, over] });
    expect(hours(res).recesses).toEqual([]);
    // Os dias em que a clínica já fechou continuam: ele termina ontem.
    expect(
      t.prisma.clinicClosure.rows.map(({ id, endDate }) => [id, endDate]),
    ).toEqual([
      [ongoing, date('2026-12-21')],
      [over, date('2026-12-21')],
    ]);
    expect(lastChanges()).toEqual({
      ended: [
        {
          ...{ name: 'Recesso', startDate: '2026-12-20' },
          endDate: { from: TODAY, to: '2026-12-21' },
        },
      ],
    });
    // Outra aba já tirou.
    expect(outcome(await saveHours({ removeClosureIds: [ongoing] }))).toBe(
      '200',
    );
    expect(audits()).toHaveLength(1);
  });
});

it('os parâmetros vão de 5 a 60 minutos', async () => {
  const set = (arrivalAlertMinutes: unknown) =>
    ana.patch(path('parameters'), { arrivalAlertMinutes });
  expect((await ana.get(path('parameters'))).body).toEqual({
    arrivalAlertMinutes: 15,
  });
  for (const bad of [4, 61, 7.5, '10', null]) {
    expect(outcome(await set(bad))).toBe('400 VALIDATION_ERROR');
  }
  expect((await set(60)).body).toEqual({ arrivalAlertMinutes: 60 });
  await set(60);
  expect(audits()).toMatchObject([
    {
      action: 'clinic.parameters_changed',
      changes: { arrivalAlertMinutes: { from: 15, to: 60 } },
    },
  ]);
});
