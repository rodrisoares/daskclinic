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
import type { ServicesView, ServiceView } from '../services/catalog-view';
import { totpCodeAt } from '../auth/two-factor/totp';
import { SERVICE_COLORS } from '../services/services.dto';
import { uploadsRoot } from '../storage/uploads-root';
import type { MyProfessionalView } from './my-professional.service';
import type { ProfessionalsView } from './professionals.service';

const NOWHERE = '99999999-9999-4999-8999-999999999999';
const MORNING = { opensAt: '08:00', closesAt: '12:00' };
const AFTERNOON = { opensAt: '13:00', closesAt: '18:00' };

type Row = Record<string, unknown> & { id: string };
let t: AuthApp;
let clinic: { id: string };
let other: { id: string };
let plan: Record<string, unknown>;
/** A dona, que não atende, e duas pessoas que atendem. */
let ana: Browser;
let carla: Browser;
let carlaId: string;
let beatriz: Browser;
let beatrizId: string;
let ips = 0;

const enter = async (
  name: string,
  role: 'OWNER' | 'RECEPTION' | 'PROFESSIONAL' = 'OWNER',
  clinicId = clinic.id,
) => {
  const person = Object.assign(t.person(), { name });
  t.join(person.id, clinicId, role);
  ips += 1;
  const browser = new Browser(t.app, `198.51.100.${ips}`);
  await browser.login(person.email, PASSWORD);
  return browser;
};
/** O perfil de quem entrou por último. */
const profile = (displayName: string, color: string, clinicId = clinic.id) =>
  t.prisma.professionalProfile.put({
    ...{ clinicId, displayName, color },
    memberId: t.prisma.clinicMember.rows.at(-1)?.id,
  }).id as string;
const profileRow = (id: string) =>
  t.prisma.professionalProfile.rows.find((row) => row.id === id) as Row;
const service = (name: string, changes: object = {}, sortOrder = 1) =>
  t.prisma.service.put({
    ...{ clinicId: clinic.id, name, kind: 'PROCEDURE' },
    categoryId: t.prisma.serviceCategory.rows.find(
      (row) => row.clinicId === clinic.id && row.sortOrder === sortOrder,
    )?.id,
    ...{ consultationKind: null, durationMinutes: 60, priceCents: 18000 },
    ...{ color: '#D6457A', prepMinutes: 0, waitStartMinutes: null },
    ...{ waitDurationMinutes: null, showOnline: false, showPriceOnline: true },
    ...changes,
  }) as Row;
const view = ({ body }: Answer) => body as unknown as ProfessionalsView;
const mine = ({ body }: Answer) => body as unknown as MyProfessionalView;
const serviceView = ({ body }: Answer) => body as unknown as ServiceView;
const patch = (id: string, body: object, from = ana) =>
  from.patch(`/professionals/${id}`, body);
const fields = ({ body }: Answer) =>
  (body.error?.details.fields ?? {}) as Record<string, string[]>;
const audits = () =>
  t.prisma.auditLog.rows.filter(({ action }) =>
    /^(professional|service)\./.test(String(action)),
  );
/** "Eu também atendo", da dona. */
const attend = async (alsoAttends: boolean) =>
  expect(outcome(await ana.post('/team/attendance', { alsoAttends }))).toBe(
    '200',
  );
const day = (weekday: number, ...periods: object[]) => ({ weekday, periods });

beforeEach(async () => {
  freezeClock();
  ips = 0;
  t = await createAuthApp();
  clinic = t.clinic('Clínica Modelo');
  other = t.clinic('Outra');
  const prices = t.prisma.priceTable.put({ baseMonthlyCents: 7990 });
  for (const { id } of [other, clinic]) {
    plan = t.prisma.subscription.put({
      ...{ clinicId: id, priceTableId: prices.id, status: 'ACTIVE' },
      ...{ cycle: 'MONTHLY', seats: 9 },
    });
  }
  for (const weekday of [1, 2, 3, 4, 5]) {
    for (const period of [MORNING, AFTERNOON]) {
      t.prisma.businessHours.put({ clinicId: clinic.id, weekday, ...period });
    }
  }
  carla = await enter('Carla Souza', 'PROFESSIONAL');
  carlaId = profile('Carla Souza', SERVICE_COLORS[0]);
  beatriz = await enter('Beatriz Melo', 'PROFESSIONAL');
  beatrizId = profile('Beatriz Melo', SERVICE_COLORS[1]);
  ana = await enter('Ana Lima');
}, 20_000);
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
  await rm(join(uploadsRoot(), 'clinics', clinic.id), {
    recursive: true,
    force: true,
  });
});

/** A data do protocolo que a tela mostra agora. */
const seenAt = (id: string) =>
  (
    (t.prisma.service.rows.find((row) => row.id === id)?.protocolUpdatedAt ??
      new Date()) as Date
  ).toISOString();

describe('quem entra', () => {
  it('a lista é dos donos, e o próprio perfil é de quem atende', async () => {
    const { id } = service('Limpeza');
    const reception = await enter('Rute', 'RECEPTION');
    const closed = [
      await carla.get('/professionals'),
      await patch(carlaId, { displayName: 'X' }, carla),
      await carla.upload(`/professionals/${carlaId}/photo`, png()),
      await carla.del(`/professionals/${carlaId}/photo`),
      await carla.send('PUT', `/services/${id}/versions/${carlaId}`, {
        seenAt: seenAt(id),
        steps: [{ text: 'Um' }],
      }),
      await reception.get('/professionals'),
      // A dona não atende.
      await ana.get('/my-professional'),
      await reception.get('/my-professional'),
      await reception.patch('/my-professional', {}),
      await reception.send('PUT', `/my-professional/protocols/${id}`, {
        seenAt: seenAt(id),
        steps: [{ text: 'Um' }],
      }),
    ];
    expect(new Set(closed.map(outcome))).toEqual(new Set(['403 FORBIDDEN']));
  });

  it('a dona que atende vê e muda o próprio perfil', async () => {
    await attend(true);
    const res = await ana.get('/my-professional');
    expect(mine(res).professional).toMatchObject({
      ...{ displayName: 'Ana Lima', isMe: true, isHolder: true },
      ...{ color: SERVICE_COLORS[2], showOnline: false, serviceIds: [] },
    });
    expect(mine(res).holderName).toBe('Ana Lima');
  });

  it('em somente leitura, vê tudo e não grava nada', async () => {
    Object.assign(plan, {
      ...{ status: 'READ_ONLY', readOnlyReason: 'TRIAL_ENDED' },
      readOnlySince: new Date(),
    });
    expect(outcome(await ana.get('/professionals'))).toBe('200');
    expect(outcome(await carla.get('/my-professional'))).toBe('200');
    const { id } = service('Limpeza');
    const own = `/my-professional/protocols/${id}`;
    const body = { steps: [{ text: 'Um' }], seenAt: seenAt(id) };
    const writes = [
      await patch(carlaId, { displayName: 'X' }),
      await ana.upload(`/professionals/${carlaId}/photo`, png()),
      await ana.send('PUT', `/services/${id}/versions/${carlaId}`, body),
      await carla.patch('/my-professional', { displayName: 'X' }),
      await carla.upload('/my-professional/photo', png()),
      await carla.send('PUT', own, body),
      ...[await carla.post(`${own}/check`, body), await carla.del(own)],
    ];
    expect(new Set(writes.map(outcome))).toEqual(
      new Set(['403 CLINIC_READ_ONLY']),
    );
  });

  it('quem é de outra clínica, ou está sem agenda, não existe', async () => {
    const bia = await enter('Bia', 'OWNER', other.id);
    profileRow(beatrizId).isActive = false;
    const answers = [
      await patch(carlaId, { displayName: 'X' }, bia),
      await bia.del(`/professionals/${carlaId}/photo`),
      await patch(beatrizId, { displayName: 'X' }),
      await patch(NOWHERE, {}),
    ];
    expect(new Set(answers.map(outcome))).toEqual(new Set(['404 NOT_FOUND']));
    expect(view(await bia.get('/professionals')).professionals).toEqual([]);
    expect(outcome(await beatriz.get('/my-professional'))).toBe(
      '403 FORBIDDEN',
    );
    const { professionals } = view(await ana.get('/professionals'));
    expect(professionals.map(({ displayName }) => displayName)).toEqual([
      'Carla Souza',
    ]);
  });
});

describe('perfil', () => {
  it('arruma os textos e registra só o que mudou', async () => {
    const res = await patch(carlaId, {
      ...{ displayName: '  Dra.  Carla ', specialty: ' ', council: 'CRBM 1' },
      ...{ color: SERVICE_COLORS[1].toLowerCase(), showOnline: true },
    });
    // A cor pode repetir.
    expect(view(res).professionals[1]).toMatchObject({
      ...{ displayName: 'Dra. Carla', specialty: null, council: 'CRBM 1' },
      ...{ color: SERVICE_COLORS[1], showOnline: true, name: 'Carla Souza' },
      ...{ role: 'PROFESSIONAL', photo: null, isMe: false },
    });
    expect(audits()).toMatchObject([
      {
        ...{ action: 'professional.changed', category: 'clinic' },
        ...{ entityId: carlaId, details: { name: 'Dra. Carla' } },
      },
    ]);
    expect(audits()[0].changes).toEqual({
      displayName: { from: 'Carla Souza', to: 'Dra. Carla' },
      council: { from: null, to: 'CRBM 1' },
      color: { from: SERVICE_COLORS[0], to: SERVICE_COLORS[1] },
      showOnline: { from: false, to: true },
    });
    await patch(carlaId, { displayName: 'Dra. Carla', council: 'CRBM 1' });
    await patch(carlaId, {});
    expect(audits()).toHaveLength(1);
  });

  it.each([
    ['displayName', 120],
    ['specialty', 80],
    ['council', 40],
  ])('%s vai até %i letras', async (field, max) => {
    const text = 'a'.repeat(max);
    expect(outcome(await patch(carlaId, { [field]: text }))).toBe('200');
    const res = await patch(carlaId, { [field]: `${text}a` });
    expect(Object.keys(fields(res))).toEqual([field]);
  });

  it('recusa o que não serve, e à própria pessoa os campos dos donos', async () => {
    for (const body of [
      ...[{ displayName: ' ' }, { displayName: null }, { color: '#000000' }],
      ...[{ showOnline: null }, { addServiceIds: ['x'] }, { userId: 'x' }],
      { addServiceIds: [NOWHERE] },
    ]) {
      const res = await patch(carlaId, body);
      expect(outcome(res)).toBe('400 VALIDATION_ERROR');
      expect(Object.keys(fields(res))).toEqual(Object.keys(body));
    }
    for (const body of [
      ...[{ color: SERVICE_COLORS[2] }, { showOnline: true }],
      ...[{ addServiceIds: [] }, { removeServiceIds: [] }],
    ]) {
      expect(outcome(await carla.patch('/my-professional', body))).toBe(
        '400 VALIDATION_ERROR',
      );
    }
    const res = await carla.patch('/my-professional', { specialty: 'Corpo' });
    expect(mine(res).professional).toMatchObject({
      ...{ specialty: 'Corpo', isMe: true },
    });
  });

  it('avisa a falta do registro só para quem faz injetáveis', async () => {
    const face = service('Limpeza');
    const lips = service('Preenchimento', {}, 3);
    const missing = (res: Answer) =>
      view(res).professionals.map(({ missingCouncil }) => missingCouncil);
    expect(missing(await patch(carlaId, { addServiceIds: [face.id] }))).toEqual(
      [false, false],
    );
    expect(missing(await patch(carlaId, { addServiceIds: [lips.id] }))).toEqual(
      [false, true],
    );
    lips.isActive = false;
    expect(missing(await ana.get('/professionals'))).toEqual([false, false]);
    lips.isActive = true;
    expect(missing(await patch(carlaId, { council: 'CRBM 1' }))).toEqual([
      ...[false, false],
    ]);
  });
});

describe('grade', () => {
  it('grava só os dias que vieram, em ordem', async () => {
    const res = await patch(carlaId, {
      week: [day(1, AFTERNOON, MORNING), day(2, MORNING), day(3)],
    });
    const { professionals, clinicWeek } = view(res);
    expect(professionals[1].week).toHaveLength(7);
    expect(professionals[1].week.slice(0, 3)).toEqual([
      ...[day(1, MORNING, AFTERNOON), day(2, MORNING), day(3)],
    ]);
    expect(clinicWeek[0]).toEqual(day(1, MORNING, AFTERNOON));
    expect(audits()).toMatchObject([
      { action: 'professional.schedule_changed' },
    ]);
    const own = await carla.patch('/my-professional', { week: [day(2)] });
    expect(mine(own).professional.week[1]).toEqual(day(2));
    expect(mine(own).professional.week[0]).toEqual(day(1, MORNING, AFTERNOON));
    await carla.patch('/my-professional', { week: [day(2)] });
    expect(audits()).toHaveLength(2);
  });

  it.each([
    [
      'O fim precisa vir depois do começo.',
      [{ opensAt: '10:00', closesAt: '10:00' }],
    ],
    [
      'O segundo período começa antes de o primeiro acabar.',
      [MORNING, { opensAt: '11:00', closesAt: '12:00' }],
    ],
    ['Fora do horário da clínica.', [{ opensAt: '07:59', closesAt: '12:00' }]],
    // Atravessa o intervalo da clínica.
    ['Fora do horário da clínica.', [{ opensAt: '11:00', closesAt: '14:00' }]],
  ])('recusa: %s %j', async (message, periods) => {
    const res = await patch(carlaId, { week: [day(1), day(2, ...periods)] });
    expect(outcome(res)).toBe('400 VALIDATION_ERROR');
    expect(fields(res)).toEqual({ 'week.1.periods': [message] });
    expect(t.prisma.workSchedule.rows).toEqual([]);
  });

  it('num dia fechado, nada serve', async () => {
    const res = await patch(carlaId, { week: [day(7, MORNING)] });
    expect(fields(res)).toHaveProperty(['week.0.periods']);
  });

  it('a clínica que encolhe corta as grades de vez, também a de quem saiu', async () => {
    await patch(carlaId, {
      week: [day(1, MORNING, AFTERNOON), day(2, MORNING)],
    });
    await patch(beatrizId, { week: [day(1, MORNING)] });
    profileRow(beatrizId).isActive = false;
    const short = { opensAt: '10:00', closesAt: '15:00' };
    const save = (...week: object[]) =>
      ana.patch('/clinic-settings/hours', { week });
    const res = await save(day(1, short));
    expect(outcome(res)).toBe('200');
    const left = [
      ...[{ opensAt: '10:00', closesAt: '12:00' }],
      { opensAt: '13:00', closesAt: '15:00' },
    ];
    // Só quem tem agenda agora vai para a tela.
    const { schedules } = res.body as unknown as {
      schedules: { displayName: string; week: object[] }[];
    };
    expect(schedules).toHaveLength(1);
    expect(schedules[0].week.slice(0, 2)).toEqual([
      ...[day(1, ...left), day(2, MORNING)],
    ]);
    const hours = t.prisma.auditLog.rows.at(-1);
    expect(hours).toMatchObject({
      changes: {
        schedules: [
          { name: 'Beatriz Melo', week: { 1: expect.anything() as object } },
          { name: 'Carla Souza', week: { 1: expect.anything() as object } },
        ],
      },
    });
    // Voltar ao horário antigo não devolve nada.
    await save(day(1, { opensAt: '08:00', closesAt: '18:00' }));
    const back = view(await ana.get('/professionals')).professionals[0];
    expect(back.week[0]).toEqual(day(1, ...left));
    expect(t.prisma.auditLog.rows.at(-1)?.changes).not.toHaveProperty(
      'schedules',
    );
  });
});

describe('serviços que realiza', () => {
  it('desmarcar guarda os valores, e marcar de novo os devolve', async () => {
    const { id } = service('Peeling');
    const inactive = service('Antigo', { isActive: false });
    await patch(carlaId, { addServiceIds: [id, inactive.id] });
    expect(audits().at(-1)?.changes).toEqual({
      services: { from: [], to: ['Antigo', 'Peeling'] },
    });
    await ana.patch(`/services/${id}`, {
      professionals: [{ id: carlaId, performs: true, priceCents: 32000 }],
    });
    const own = [
      { professionalId: carlaId, priceCents: 32000, durationMinutes: null },
    ];
    const off = view(await patch(carlaId, { removeServiceIds: [id] }));
    expect(off.professionals[1].serviceIds).toEqual([inactive.id]);
    // O valor guardado vai junto, para a tela dizer o que volta.
    const peeling = ({ services }: ProfessionalsView) =>
      services.find((item) => item.id === id);
    expect(peeling(off)?.own).toEqual(own);
    const hidden = serviceView(await ana.get(`/services/${id}`));
    expect(hidden.performers).toEqual([]);
    expect(hidden.professionals[1]).toMatchObject({
      ...{ performs: false, priceCents: 32000, durationMinutes: null },
      ...{ version: null, isMe: false },
    });
    const on = view(await patch(carlaId, { addServiceIds: [id] }));
    expect(on.professionals[1].serviceIds.sort()).toEqual(
      [id, inactive.id].sort(),
    );
    expect(peeling(on)?.own).toEqual(own);
    const count = audits().length;
    await patch(carlaId, { addServiceIds: [id], removeServiceIds: [] });
    expect(audits()).toHaveLength(count);
  });

  it('o mesmo serviço nas duas listas fica desmarcado', async () => {
    const { id } = service('Peeling');
    const both = { addServiceIds: [id, id], removeServiceIds: [id] };
    const res = view(await patch(carlaId, both));
    expect(res.professionals[1].serviceIds).toEqual([]);
    expect(audits()).toEqual([]);
  });

  it('não volta com uma duração em que a espera não cabe mais', async () => {
    const row = service('Peeling');
    t.prisma.professionalService.put({
      ...{ clinicId: clinic.id, professionalId: carlaId, serviceId: row.id },
      ...{ isActive: false, durationMinutes: 30 },
    });
    Object.assign(row, { waitStartMinutes: 20, waitDurationMinutes: 20 });
    const res = await patch(carlaId, { addServiceIds: [row.id] });
    expect(fields(res)).toEqual({
      addServiceIds: [
        'Peeling: A espera precisa caber na duração do atendimento.',
      ],
    });
  });
});

describe('quem realiza, no serviço', () => {
  const save = (id: string, professionals: object[], rest: object = {}) =>
    ana.patch(`/services/${id}`, { ...rest, professionals });

  it('grava com o serviço novo e aparece na lista', async () => {
    const { categoryId } = service('Modelo');
    const res = await ana.post('/services', {
      ...{ name: 'Peeling', categoryId, kind: 'PROCEDURE' },
      ...{ durationMinutes: 60, priceCents: 100, color: '#D6457A' },
      ...{ prepMinutes: 0, isActive: true, showOnline: false },
      showPriceOnline: true,
      professionals: [
        { id: carlaId, performs: true, durationMinutes: 45 },
        { id: beatrizId, performs: true },
      ],
    });
    const performers = [
      { professionalId: beatrizId, priceCents: null, durationMinutes: null },
      { professionalId: carlaId, priceCents: null, durationMinutes: 45 },
    ];
    expect(serviceView(res).performers).toEqual(performers);
    const list = (await ana.get('/services')).body as unknown as ServicesView;
    expect(list.services.map((item) => item.performers)).toEqual([
      ...[[], performers],
    ]);
    expect(list.professionals[0]).toEqual({
      ...{ id: beatrizId, displayName: 'Beatriz Melo', name: 'Beatriz Melo' },
      ...{ color: SERVICE_COLORS[1], photo: null },
    });
    expect(audits().at(-1)?.changes).toMatchObject({
      professionals: [
        { name: 'Beatriz Melo', performs: { from: false, to: true } },
        {
          ...{ name: 'Carla Souza', performs: { from: false, to: true } },
          durationMinutes: { from: null, to: 45 },
        },
      ],
    });
  });

  it('registra só quem mudou, e null volta ao padrão', async () => {
    const { id } = service('Peeling');
    await save(id, [{ id: carlaId, performs: true, priceCents: 0 }]);
    await save(id, [{ id: carlaId, performs: true }]);
    expect(audits()).toHaveLength(1);
    await save(id, [{ id: carlaId, performs: true, priceCents: null }]);
    expect(audits().at(-1)?.changes).toEqual({
      professionals: [
        { name: 'Carla Souza', priceCents: { from: 0, to: null } },
      ],
    });
    // Desmarcar não mexe nos valores que vierem junto.
    await save(id, [{ id: carlaId, performs: false, priceCents: 5 }]);
    expect(audits().at(-1)?.changes).toEqual({
      professionals: [
        { name: 'Carla Souza', performs: { from: true, to: false } },
      ],
    });
  });

  it('a espera cabe também na duração de cada pessoa', async () => {
    const { id } = service('Peeling');
    const field = `professionals.${carlaId}.durationMinutes`;
    const wait = { waitStartMinutes: 20, waitDurationMinutes: 20 };
    const short = [{ id: carlaId, performs: true, durationMinutes: 39 }];
    expect(outcome(await save(id, short))).toBe('200');
    // Quem já tinha a duração curta também conta quando a espera muda.
    expect(fields(await ana.patch(`/services/${id}`, wait))).toEqual({
      [field]: ['A espera precisa caber na duração do atendimento.'],
    });
    expect(Object.keys(fields(await save(id, short, wait)))).toEqual([field]);
  });

  it('a duração guardada em que a espera nova não cabe é apagada', async () => {
    const { id } = service('Peeling');
    const values = { performs: true, priceCents: 9_900, durationMinutes: 30 };
    await save(id, [
      ...[carlaId, beatrizId].map((one) => ({ id: one, ...values })),
    ]);
    await save(id, [{ id: carlaId, performs: false }]);
    profileRow(beatrizId).isActive = false;
    const wait = { waitStartMinutes: 20, waitDurationMinutes: 20 };
    expect(outcome(await ana.patch(`/services/${id}`, wait))).toBe('200');
    const cut = { from: 30, to: null };
    expect(audits().at(-1)).toMatchObject({
      changes: {
        professionals: [
          { name: 'Carla Souza', durationMinutes: cut },
          { name: 'Beatriz Melo', durationMinutes: cut },
        ],
      },
    });
    expect(outcome(await patch(carlaId, { addServiceIds: [id] }))).toBe('200');
    profileRow(beatrizId).isActive = true;
    const { professionals } = serviceView(await ana.get(`/services/${id}`));
    expect(professionals).toMatchObject([
      { performs: true, priceCents: 9_900, durationMinutes: null },
      { performs: true, priceCents: 9_900, durationMinutes: null },
    ]);
  });

  it('recusa os limites e quem não tem agenda', async () => {
    const { id } = service('Peeling');
    for (const value of [
      ...[{ priceCents: -1 }, { priceCents: 10_000_000 }],
      ...[{ durationMinutes: 4 }, { durationMinutes: 721 }],
    ]) {
      const res = await save(id, [{ id: carlaId, performs: true, ...value }]);
      expect(outcome(res)).toBe('400 VALIDATION_ERROR');
    }
    profileRow(beatrizId).isActive = false;
    for (const missing of [NOWHERE, beatrizId]) {
      expect(outcome(await save(id, [{ id: missing, performs: true }]))).toBe(
        '409 CONFLICT',
      );
    }
    expect(audits()).toEqual([]);
  });
});

describe('versão própria do protocolo', () => {
  let id: string;
  const own = () => `/my-professional/protocols/${id}`;
  const write = (steps: unknown, from = carla) =>
    from.send('PUT', own(), { steps, seenAt: seenAt(id) });
  const check = (at = seenAt(id)) =>
    carla.post(`${own()}/check`, { seenAt: at });
  const clinicSteps = (...texts: string[]) =>
    ana.send('PUT', `/services/${id}/protocol`, {
      steps: texts.map((text) => ({ text })),
    });
  const version = (res: Answer) => mine(res).protocols[0].own;
  const bells = () =>
    t.prisma.notification.rows.filter(
      ({ kind }) => kind === 'service.protocol_changed',
    );

  beforeEach(async () => {
    ({ id } = service('Limpeza'));
    await patch(carlaId, { addServiceIds: [id] });
    await clinicSteps('Um', 'Dois');
  });

  it('escrever, editar, conferir e voltar ao da clínica', async () => {
    const first = mine(await carla.get('/my-professional'));
    expect(first.serviceNames).toEqual(['Limpeza']);
    expect(first.protocols).toMatchObject([
      { serviceId: id, name: 'Limpeza', own: null },
    ]);
    const [one, two] = first.protocols[0].clinic?.steps ?? [];
    expect(outcome(await check())).toBe('404 NOT_FOUND');
    const made = version(await write([one, { ...two, text: 'Dois, meu' }]));
    // O passo que veio da clínica mantém o id dela.
    expect(made).toMatchObject({
      steps: [one, { id: two.id, text: 'Dois, meu' }],
      ...{ updatedByName: 'Carla Souza', updatedByMe: true },
      ...{ isOutdated: false, seenSteps: [one, two] },
    });
    advance(60_000);
    await clinicSteps('Um', 'Dois', 'Três');
    const old = version(await carla.get('/my-professional'));
    expect(old).toMatchObject({ isOutdated: true, seenSteps: [one, two] });
    const checked = await check();
    expect(outcome(checked)).toBe('200');
    expect(version(checked)).toMatchObject({
      ...{ isOutdated: false, updatedAt: old?.updatedAt, steps: old?.steps },
    });
    expect(version(await carla.del(own()))).toBeNull();
    await carla.del(own());
    // Conferir não vai para a auditoria, nem apagar o que não há.
    expect(
      audits()
        .map(({ action }) => action)
        .filter((action) => String(action).includes('professional.protocol')),
    ).toEqual([
      ...['professional.protocol_written', 'professional.protocol_removed'],
    ]);
    expect(audits().at(-1)).toMatchObject({
      details: { name: 'Carla Souza', service: 'Limpeza' },
      changes: { protocolSteps: { from: ['Um', 'Dois, meu'], to: null } },
    });
  });

  it('não confere uma mudança da clínica que a pessoa não viu', async () => {
    const now = async () => version(await carla.get('/my-professional'));
    await write([{ text: 'Meu' }]);
    advance(60_000);
    await clinicSteps('Dois');
    const old = seenAt(id);
    advance(60_000);
    await clinicSteps('Três');
    const refused = await check(old);
    expect(outcome(refused)).toBe('409 CONFLICT');
    expect((await now())?.isOutdated).toBe(true);
    // O texto é salvo, e a versão continua por conferir.
    for (const text of ['Meu', 'Outro meu']) {
      const body = { steps: [{ text }], seenAt: old };
      const saved = version(await carla.send('PUT', own(), body));
      expect(saved).toMatchObject({ isOutdated: true, steps: [{ text }] });
    }
    expect(version(await check())?.isOutdated).toBe(false);
    expect(outcome(await carla.post(`${own()}/check`, {}))).toBe(
      '400 VALIDATION_ERROR',
    );
  });

  it('salvar sem mudar o texto só confere', async () => {
    await write([{ text: 'Meu' }]);
    await clinicSteps('Outro');
    const count = audits().length;
    expect(version(await write([{ text: ' Meu ' }]))?.isOutdated).toBe(false);
    expect(audits()).toHaveLength(count);
  });

  it('a mudança da clínica avisa quem tem versão, menos quem mudou', async () => {
    // A dona também atende e tem a versão dela.
    await attend(true);
    const profiles = t.prisma.professionalProfile.rows;
    await patch(profiles.at(-1)?.id as string, { addServiceIds: [id] });
    // A Beatriz realiza, mas usa o da clínica.
    await patch(beatrizId, { addServiceIds: [id] });
    await write([{ text: 'Meu' }]);
    await write([{ text: 'Da dona' }], ana);
    await clinicSteps('Um', 'Dois');
    expect(bells()).toEqual([]);
    await clinicSteps('Novo');
    const carlaUser = t.prisma.user.rows.find((u) => u.name === 'Carla Souza');
    expect(bells()).toMatchObject([
      {
        ...{ userId: carlaUser?.id, clinicId: clinic.id, category: 'agenda' },
        title: 'Protocolo da clínica mudou',
        body: 'Ana Lima mudou o protocolo de Limpeza. Confira a sua versão.',
        ...{ link: '/app/meu-perfil/protocolos', screen: 'Protocolos' },
      },
    ]);
    expect(version(await ana.get('/my-professional'))?.isOutdated).toBe(true);
    // Sem protocolo, não há o que conferir. A versão fica guardada.
    await clinicSteps();
    expect(bells()).toHaveLength(1);
    expect(mine(await carla.get('/my-professional')).protocols).toEqual([
      { serviceId: id, name: 'Limpeza', clinic: null, own: null },
    ]);
    expect(outcome(await write([{ text: 'X' }]))).toBe('409 CONFLICT');
    await clinicSteps('De volta');
    expect(bells()).toHaveLength(2);
    // Quem deixou de realizar não é avisado.
    await patch(carlaId, { removeServiceIds: [id] });
    await clinicSteps('Outra vez');
    expect(bells()).toHaveLength(2);
    expect(outcome(await write([{ text: 'X' }]))).toBe('404 NOT_FOUND');
  });

  it('os donos editam a versão que existe, sem aviso', async () => {
    const path = `/services/${id}/versions/${carlaId}`;
    const steps = [{ text: 'Da Ana' }];
    const edit = (next: unknown = steps) =>
      ana.send('PUT', path, { steps: next, seenAt: seenAt(id) });
    expect(outcome(await edit())).toBe('404 NOT_FOUND');
    await write([{ text: 'Meu' }]);
    await clinicSteps('Novo');
    const count = bells().length;
    const res = await edit();
    expect(serviceView(res).professionals[1]).toMatchObject({
      ...{ performs: true, isMe: false },
      version: {
        ...{ steps, isOutdated: false, updatedByMe: true },
        ...{ updatedByName: 'Ana Lima', seenSteps: [{ text: 'Novo' }] },
      },
    });
    expect(bells()).toHaveLength(count);
    expect(version(await carla.get('/my-professional'))).toMatchObject({
      ...{ updatedByName: 'Ana Lima', updatedByMe: false },
    });
    for (const [bad, field] of [
      ...([[[], 'steps']] as const),
      [[{ text: ' ' }], 'steps.0.text'],
      [Array.from({ length: 51 }, () => ({ text: 'a' })), 'steps'],
      [[{ text: 'a'.repeat(1001) }], 'steps.0.text'],
    ] as const) {
      const refused = await edit(bad);
      expect(Object.keys(fields(refused))).toEqual([field]);
    }
    profileRow(carlaId).isActive = false;
    expect(outcome(await edit())).toBe('404 NOT_FOUND');
  });

  it('a dona que atende se reconhece no serviço', async () => {
    await attend(true);
    const { professionals } = serviceView(await ana.get(`/services/${id}`));
    expect(professionals.map(({ name, isMe }) => [name, isMe])).toEqual([
      ...[
        ['Ana Lima', true],
        ['Beatriz Melo', false],
      ],
      ['Carla Souza', false],
    ]);
  });

  it('pelo suporte, o aviso vai a todos e sem nome', async () => {
    await write([{ text: 'Meu' }]);
    const staff = t.person({ platformRole: 'ATTENDANT' });
    const julia = new Browser(t.app, '198.51.100.99');
    await julia.login(staff.email, PASSWORD);
    const { body } = await julia.post('/auth/two-factor/setup', {});
    await julia.post('/auth/two-factor/enable', {
      code: totpCodeAt(body.secret as string, Date.now()),
    });
    const carlaUser = t.prisma.user.rows.find((u) => u.name === 'Carla Souza');
    const asOwner = t.prisma.clinicMember.rows.at(-1);
    await julia.post(`/platform/clinics/${clinic.id}/support-access`, {
      ...{ memberId: asOwner?.id, reason: 'ajuste', password: PASSWORD },
    });
    const change = () =>
      julia.send('PUT', `/services/${id}/protocol`, {
        steps: [{ text: 'Novo' }],
      });
    expect((await change()).status).toBe(403);
    await julia.post('/support-access/unlock', { password: PASSWORD });
    expect(outcome(await change())).toBe('200');
    expect(bells()).toMatchObject([
      {
        userId: carlaUser?.id,
        body: 'O protocolo de Limpeza mudou. Confira a sua versão.',
      },
    ]);
  });

  it('o serviço que vira consulta esconde a versão', async () => {
    await write([{ text: 'Meu' }]);
    await ana.patch(`/services/${id}`, {
      ...{ kind: 'CONSULTATION', consultationKind: 'OTHER' },
    });
    expect(mine(await carla.get('/my-professional')).protocols).toEqual([]);
    const people = async () =>
      serviceView(await ana.get(`/services/${id}`)).professionals;
    expect((await people())[1].version).toBeNull();
    expect(outcome(await write([{ text: 'X' }]))).toBe('404 NOT_FOUND');
    await ana.patch(`/services/${id}`, { kind: 'PROCEDURE' });
    expect((await people())[1].version?.steps).toMatchObject([{ text: 'Meu' }]);
  });
});

describe('foto', () => {
  const path = (id: string) => `/professionals/${id}/photo`;
  const photoOf = (res: Answer) =>
    view(res).professionals.find(({ id }) => id === carlaId)?.photo;

  it('troca, mostra a qualquer pessoa da clínica e tira', async () => {
    const res = await ana.upload(path(carlaId), png(80));
    const first = photoOf(res);
    expect(first).toEqual({ version: expect.any(String) as string });
    expect(t.prisma.storedFile.rows).toMatchObject([
      { kind: 'PROFESSIONAL_PHOTO', clinicId: clinic.id, sizeBytes: 80 },
    ]);
    const seen = await beatriz.get(`${path(carlaId)}?v=${first?.version}`);
    expect(outcome(seen)).toBe('200');
    expect(seen.bytes).toEqual(png(80));
    const own = await carla.upload('/my-professional/photo', png(90));
    expect(mine(own).professional.photo).not.toEqual(first);
    expect(t.prisma.storedFile.rows).toHaveLength(1);
    const bia = await enter('Bia', 'OWNER', other.id);
    expect(outcome(await bia.get(path(carlaId)))).toBe('404 NOT_FOUND');
    expect(
      mine(await carla.del('/my-professional/photo')).professional.photo,
    ).toBeNull();
    expect(photoOf(await ana.del(path(carlaId)))).toBeNull();
    expect(outcome(await beatriz.get(path(carlaId)))).toBe('404 NOT_FOUND');
    expect(audits().map(({ action }) => action)).toEqual([
      ...['professional.photo_changed', 'professional.photo_changed'],
      'professional.photo_removed',
    ]);
  });

  it('recusa o que não é imagem, a grande demais e a falta de espaço', async () => {
    const send = (bytes: Buffer) => ana.upload(path(carlaId), bytes);
    const bad = [
      ...[await send(Buffer.from('oi')), await send(png(1024 ** 2 + 1))],
    ];
    for (const res of bad) expect(res.status).toBeGreaterThanOrEqual(400);
    const row = t.prisma.clinic.rows.find(({ id }) => id === clinic.id) as Row;
    row.storageUsedBytes = BigInt(100 * 1024 ** 3);
    expect(outcome(await send(png()))).toBe('409 STORAGE_FULL');
    expect(audits()).toEqual([]);
  });
});

describe('quem ganha e quem perde a agenda', () => {
  const members = () => t.prisma.clinicMember.rows as Row[];
  const idOf = (name: string) => {
    const user = t.prisma.user.rows.find((row) => row.name === name);
    return members().find(({ userId }) => userId === user?.id)?.id as string;
  };
  const act = (name: string, action: string, body: object = {}) =>
    ana.post(`/team/members/${idOf(name)}/${action}`, {
      ...{ password: PASSWORD, ...body },
    });

  it('desativar guarda tudo, e reativar devolve, com o link', async () => {
    const { id } = service('Limpeza');
    await patch(carlaId, {
      ...{ showOnline: true, week: [day(1, MORNING)], addServiceIds: [id] },
    });
    const before = view(await ana.get('/professionals')).professionals[1];
    expect(outcome(await act('Carla Souza', 'deactivate'))).toBe('200');
    expect(profileRow(carlaId).isActive).toBe(false);
    expect(view(await ana.get('/professionals')).professionals).toHaveLength(1);
    expect(serviceView(await ana.get(`/services/${id}`))).toMatchObject({
      performers: [],
    });
    expect(outcome(await act('Carla Souza', 'reactivate'))).toBe('200');
    const after = view(await ana.get('/professionals')).professionals[1];
    expect(after).toEqual({ ...before, joinedAt: after.joinedAt });
  });

  it('as cores: a primeira livre e, sem nenhuma, a menos usada', async () => {
    for (const color of SERVICE_COLORS.slice(2)) {
      await enter('Mais', 'PROFESSIONAL');
      profile('Mais', color);
    }
    await enter('Mais uma', 'PROFESSIONAL');
    profile('Mais uma', SERVICE_COLORS[0]);
    await attend(true);
    const { rows } = t.prisma.professionalProfile;
    expect(rows.at(-1)?.color).toBe(SERVICE_COLORS[1]);
    const count = rows.length;
    // Desligar e ligar de novo volta ao mesmo perfil.
    await attend(false);
    await attend(true);
    expect(rows).toHaveLength(count);
  });
});
