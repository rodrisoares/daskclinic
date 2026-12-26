import {
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { type Answer, Browser, outcome } from '../../test/auth/browser';
import type { SessionView } from '../auth/session-view';
import type { ServicesView, ServiceView } from './catalog-view';

const NOW = '2026-12-22T12:00:00.000Z';
const NOWHERE = '99999999-9999-4999-8999-999999999999';

let t: AuthApp;
let ana: Browser;
let clinic: { id: string };
let other: { id: string };
let plan: Record<string, unknown>;
let ips = 0;

const enter = async (
  role: 'OWNER' | 'RECEPTION' | 'PROFESSIONAL' = 'OWNER',
  clinicId = clinic.id,
) => {
  const person = t.person();
  t.join(person.id, clinicId, role);
  ips += 1;
  const browser = new Browser(t.app, `198.51.100.${ips}`);
  await browser.login(person.email, PASSWORD);
  return browser;
};
const categoryOf = (clinicId: string, sortOrder = 1) =>
  t.prisma.serviceCategory.rows.find(
    (row) => row.clinicId === clinicId && row.sortOrder === sortOrder,
  )?.id as string;

/** Um procedimento com o mínimo, e o que o teste mudar. */
const procedure = (changes: object = {}) => ({
  ...{ name: 'Limpeza de pele', categoryId: categoryOf(clinic.id) },
  ...{ kind: 'PROCEDURE', durationMinutes: 60, priceCents: 18000 },
  ...{ color: '#D6457A', prepMinutes: 0, isActive: true },
  ...{ showOnline: false, showPriceOnline: true, ...changes },
});
const consultation = (changes: object = {}) =>
  procedure({
    ...{ name: 'Avaliação', kind: 'CONSULTATION' },
    ...{ consultationKind: 'EVALUATION', ...changes },
  });
const post = (body: object, from = ana) => from.post('/services', body);
const view = ({ body }: Answer) => body as unknown as ServiceView;
const create = async (body: object = procedure()) => {
  const res = await post(body);
  expect(outcome(res)).toBe('200');
  return view(res);
};
const patch = (id: string, body: object, from = ana) =>
  from.patch(`/services/${id}`, body);
const putSteps = (id: string, steps: unknown, from = ana) =>
  from.send('PUT', `/services/${id}/protocol`, { steps });
const list = async (from = ana) =>
  (await from.get('/services')).body as unknown as ServicesView;
const rename = (categories: object[], from = ana) =>
  from.patch('/service-categories', { categories });
const fields = ({ body }: Answer) =>
  (body.error?.details.fields ?? {}) as Record<string, string[]>;
const audits = () =>
  t.prisma.auditLog.rows.filter(({ action }) =>
    String(action).startsWith('service.'),
  );
const actions = () => audits().map(({ action }) => action);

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
  ana = await enter();
}, 20_000);
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
});

describe('quem entra', () => {
  it('só donos', async () => {
    const { id } = await create();
    for (const role of ['RECEPTION', 'PROFESSIONAL'] as const) {
      const browser = await enter(role);
      const answers = [
        await browser.get('/services'),
        await browser.get(`/services/${id}`),
        await post(procedure({ name: 'Outro' }), browser),
        await patch(id, { name: 'Outro' }, browser),
        await putSteps(id, [], browser),
        await rename([], browser),
      ];
      expect(new Set(answers.map(outcome))).toEqual(new Set(['403 FORBIDDEN']));
    }
  });

  it('em somente leitura, vê tudo e não grava nada', async () => {
    const { id } = await create();
    Object.assign(plan, {
      ...{ status: 'READ_ONLY', readOnlyReason: 'TRIAL_ENDED' },
      readOnlySince: new Date(),
    });
    expect(outcome(await ana.get('/services'))).toBe('200');
    expect(outcome(await ana.get(`/services/${id}`))).toBe('200');
    const writes = [
      await post(procedure({ name: 'Outro' })),
      await patch(id, { name: 'Outro' }),
      ...[await putSteps(id, []), await rename([])],
    ];
    expect(new Set(writes.map(outcome))).toEqual(
      new Set(['403 CLINIC_READ_ONLY']),
    );
  });

  it('o serviço de outra clínica não existe para quem pede', async () => {
    const { id } = await create();
    const bia = await enter('OWNER', other.id);
    const answers = [
      ...[await bia.get(`/services/${id}`), await patch(id, {}, bia)],
      ...[await putSteps(id, [], bia), await ana.get(`/services/${NOWHERE}`)],
    ];
    expect(new Set(answers.map(outcome))).toEqual(new Set(['404 NOT_FOUND']));
    expect((await list(bia)).services).toEqual([]);
    // O mesmo nome serve em outra clínica, e a categoria precisa ser dela.
    const theirs = procedure({ categoryId: categoryOf(other.id) });
    expect(outcome(await post(theirs, bia))).toBe('200');
    expect(fields(await post(procedure({ name: 'X' }), bia))).toEqual({
      categoryId: ['Escolha a categoria.'],
    });
  });

  it('60 pedidos por minuto', async () => {
    for (let i = 0; i < 60; i += 1) await ana.get('/services');
    expect(outcome(await ana.get('/services'))).toBe('429 RATE_LIMITED');
  });
});

describe('serviço novo', () => {
  it('grava, arruma os textos e registra o que veio preenchido', async () => {
    const made = await create(
      procedure({
        ...{ name: '  Limpeza   de pele\0 ', color: '#d6457a' },
        ...{ waitStartMinutes: 25, waitDurationMinutes: 35 },
        ...{ returnAfterDays: 60, suggestedSessions: 6, prepMinutes: 15 },
        ...{ preInstructions: '  ', postInstructions: ' Sem sol.\n\nOk ' },
        protocolSteps: [{ text: ' Higienizar \ud83d' }, { text: 'Aplicar' }],
      }),
    );
    expect(made).toEqual({
      ...{ id: made.id, name: 'Limpeza de pele' },
      ...{ categoryId: categoryOf(clinic.id), kind: 'PROCEDURE' },
      ...{ consultationKind: null, durationMinutes: 60, priceCents: 18000 },
      ...{ color: '#D6457A', prepMinutes: 15 },
      ...{ waitStartMinutes: 25, waitDurationMinutes: 35 },
      ...{ showOnline: false, showPriceOnline: true },
      ...{ returnAfterDays: 60, suggestedSessions: 6 },
      ...{ isActive: true, deactivatedAt: null },
      usage: { futureAppointments: 0, soldPackages: 0 },
      ...{ preInstructions: null, postInstructions: 'Sem sol.\n\nOk' },
      protocol: {
        steps: [
          { id: expect.any(String) as string, text: 'Higienizar' },
          { id: expect.any(String) as string, text: 'Aplicar' },
        ],
        ...{ updatedAt: NOW, updatedByName: 'Ana Lima' },
      },
      ...{ performers: [], professionals: [] },
    });
    expect(audits()).toHaveLength(1);
    expect(audits()[0]).toMatchObject({
      ...{ action: 'service.created', category: 'clinic', entityId: made.id },
      details: { name: 'Limpeza de pele' },
      changes: {
        category: { from: null, to: 'Facial' },
        protocolSteps: { from: null, to: ['Higienizar', 'Aplicar'] },
      },
    });
    expect(audits()[0].changes).not.toHaveProperty('preInstructions');
  });

  it('a lista vem por nome, com os inativos e sem os textos', async () => {
    await create(procedure({ name: 'Zelo' }));
    await create(procedure({ name: 'Ácido', isActive: false }));
    const { categories, services } = await list();
    expect(categories.map(({ name }) => name)).toEqual([
      ...['Facial', 'Corporal', 'Injetáveis', 'Capilar', 'Outros'],
    ]);
    expect(services).toMatchObject([
      { name: 'Ácido', isActive: false, deactivatedAt: NOW },
      { name: 'Zelo', isActive: true },
    ]);
    expect(services[0]).not.toHaveProperty('preInstructions');
    expect(services[0]).not.toHaveProperty('protocol');
  });

  it('um inativo nasce fora do link', async () => {
    const made = await create(procedure({ isActive: false, showOnline: true }));
    expect(made.showOnline).toBe(false);
  });

  it('sem os campos, a recusa aponta cada um', async () => {
    const res = await post({});
    expect(outcome(res)).toBe('400 VALIDATION_ERROR');
    expect(Object.keys(fields(res)).sort()).toEqual([
      ...['categoryId', 'color', 'durationMinutes', 'isActive', 'kind'],
      ...['name', 'prepMinutes', 'priceCents', 'showOnline'],
      'showPriceOnline',
    ]);
  });

  it('o protocolo é só do procedimento', async () => {
    const steps = { protocolSteps: [{ text: 'Passo' }] };
    expect(fields(await post(consultation(steps)))).toHaveProperty(
      'protocolSteps',
    );
    expect((await create(consultation({ protocolSteps: [] }))).protocol).toBe(
      null,
    );
  });

  it('a consulta tem tipo, e o procedimento não', async () => {
    const evaluation = await create(consultation());
    expect(evaluation.consultationKind).toBe('EVALUATION');
    for (const body of [
      consultation({ consultationKind: null }),
      procedure({ consultationKind: 'RETURN' }),
    ]) {
      const res = await post(body);
      expect(outcome(res)).toBe('400 VALIDATION_ERROR');
      expect(Object.keys(fields(res))).toEqual(['consultationKind']);
    }
  });
});

describe('limites', () => {
  const NUMBERS: [string, number, number][] = [
    ['durationMinutes', 5, 720],
    ['priceCents', 0, 9_999_999],
    ['prepMinutes', 0, 240],
    ['returnAfterDays', 1, 730],
    ['suggestedSessions', 1, 100],
  ];
  it.each(NUMBERS)('%s vai de %i a %i', async (field, min, max) => {
    const { id } = await create();
    for (const value of [min, max]) {
      expect((await patch(id, { [field]: value })).body[field]).toBe(value);
    }
    for (const value of [min - 1, max + 1, 10.5, '10']) {
      const res = await patch(id, { [field]: value });
      expect(outcome(res)).toBe('400 VALIDATION_ERROR');
      expect(Object.keys(fields(res))).toEqual([field]);
    }
  });

  it.each([
    ['name', 120],
    ['preInstructions', 2000],
    ['postInstructions', 2000],
  ])('%s vai até %i letras', async (field, max) => {
    const { id } = await create();
    const text = 'a'.repeat(max);
    expect((await patch(id, { [field]: text })).body[field]).toBe(text);
    expect(fields(await patch(id, { [field]: `${text}a` }))).toHaveProperty(
      field,
    );
  });

  it.each<object>([
    ...[{ name: ' ' }, { name: null }, { name: 7 }, { kind: null }],
    ...[{ kind: 'OUTRO' }, { categoryId: null }, { categoryId: 'x' }],
    ...[{ color: '#000000' }, { color: 7 }, { priceCents: null }],
    ...[{ showOnline: null }, { isActive: 'sim' }, { preInstructions: 7 }],
    ...[{ consultationKind: 'X' }, { protocolSteps: [] }, { id: 'x' }],
    { categoryId: NOWHERE },
  ])('recusa %j', async (body) => {
    const { id } = await create();
    const res = await patch(id, body);
    expect(outcome(res)).toBe('400 VALIDATION_ERROR');
    expect(Object.keys(fields(res))).toEqual(Object.keys(body));
    expect(actions()).toEqual(['service.created']);
  });

  it('o protocolo tem até 50 passos, de 1 a 1000 letras', async () => {
    const { id } = await create();
    const steps = (count: number, text = 'a') =>
      Array.from({ length: count }, () => ({ text }));
    const most = await putSteps(id, steps(50, 'a'.repeat(1000)));
    expect(view(most).protocol?.steps).toHaveLength(50);
    const refused = [
      [steps(51), 'steps'],
      [steps(1, 'a'.repeat(1001)), 'steps.0.text'],
      [[{ text: 'ok' }, { text: ' ' }], 'steps.1.text'],
      [null, 'steps'],
    ] as const;
    for (const [body, field] of refused) {
      expect(Object.keys(fields(await putSteps(id, body)))).toEqual([field]);
    }
    const created = await post(
      procedure({ name: 'X', protocolSteps: steps(51) }),
    );
    expect(fields(created)).toHaveProperty('protocolSteps');
  });
});

describe('tempo de espera', () => {
  const REFUSED = '400 VALIDATION_ERROR';
  const wait = (start: number | null, minutes: number | null) => ({
    ...{ waitStartMinutes: start, waitDurationMinutes: minutes },
  });

  it('são os dois campos juntos, dentro da duração', async () => {
    const { id } = await create();
    for (const body of [wait(40, 21), wait(10, null), wait(null, 10)]) {
      const res = await patch(id, body);
      expect(outcome(res)).toBe(REFUSED);
      expect(Object.keys(fields(res))).toEqual(['waitDurationMinutes']);
    }
    expect(Object.keys(fields(await patch(id, wait(0, 0))))).toEqual([
      ...['waitStartMinutes', 'waitDurationMinutes'],
    ]);
    expect((await patch(id, wait(40, 20))).body).toMatchObject(wait(40, 20));
    expect((await patch(id, wait(1, 1))).body).toMatchObject(wait(1, 1));
  });

  it('num pedido parcial, vale o serviço como fica depois', async () => {
    const { id } = await create(procedure(wait(25, 20)));
    const shorter = await patch(id, { durationMinutes: 44 });
    expect(Object.keys(fields(shorter))).toEqual(['waitDurationMinutes']);
    expect(outcome(await patch(id, { waitStartMinutes: 41 }))).toBe(REFUSED);
    expect(outcome(await patch(id, { waitStartMinutes: null }))).toBe(REFUSED);
    expect(outcome(await patch(id, { durationMinutes: 45 }))).toBe('200');
    expect(
      outcome(await patch(id, { durationMinutes: 30, ...wait(null, null) })),
    ).toBe('200');
  });
});

describe('nome repetido', () => {
  it('não conta acentos nem maiúsculas, e vale para os inativos', async () => {
    const { id } = await create(procedure({ name: 'Depilação a laser' }));
    const again = { name: 'DEPILACAO  a Laser' };
    const res = await post(procedure(again));
    expect(outcome(res)).toBe('409 NAME_TAKEN');
    expect(fields(res)).toEqual({
      name: ['Já existe um serviço com esse nome.'],
    });
    await patch(id, { isActive: false });
    const second = await create(procedure({ name: 'Outro' }));
    expect(fields(await patch(second.id, again))).toEqual({
      name: [
        'Já existe um serviço inativo com esse nome. Reative-o na lista de serviços.',
      ],
    });
    // O próprio serviço pode mudar só o jeito de escrever.
    expect((await patch(id, again)).body.name).toBe('DEPILACAO a Laser');
  });
});

describe('edição', () => {
  it('registra só o que mudou, com a categoria pelo nome', async () => {
    const { id } = await create();
    const res = await patch(id, {
      ...{ priceCents: 20000, durationMinutes: 60 },
      categoryId: categoryOf(clinic.id, 2),
    });
    expect(view(res).priceCents).toBe(20000);
    expect(audits().at(-1)).toMatchObject({ action: 'service.changed' });
    expect(audits().at(-1)?.changes).toEqual({
      category: { from: 'Facial', to: 'Corporal' },
      priceCents: { from: 18000, to: 20000 },
    });
  });

  it('sem mudança de verdade, não registra nada', async () => {
    const made = await create();
    await patch(made.id, {});
    await patch(made.id, { name: ' Limpeza de  pele', preInstructions: '' });
    await patch(made.id, { isActive: true, consultationKind: null });
    expect(actions()).toEqual(['service.created']);
  });

  it('inativar tira do link, e reativar não o devolve', async () => {
    const { id } = await create(procedure({ showOnline: true }));
    expect((await patch(id, { isActive: false })).body).toMatchObject({
      ...{ isActive: false, showOnline: false, deactivatedAt: NOW },
    });
    expect(audits().at(-1)).toMatchObject({
      action: 'service.deactivated',
      changes: {
        isActive: { from: true, to: false },
        showOnline: { from: true, to: false },
      },
    });
    // Inativo, a chave do link não liga.
    expect((await patch(id, { showOnline: true })).body.showOnline).toBe(false);
    expect(actions()).toHaveLength(2);
    expect((await patch(id, { isActive: true })).body).toMatchObject({
      ...{ isActive: true, showOnline: false, deactivatedAt: null },
    });
    expect(audits().at(-1)).toMatchObject({
      ...{ action: 'service.reactivated' },
      changes: { isActive: { from: false, to: true } },
    });
  });

  it('inativar e mudar o resto juntos dá um registro para cada coisa', async () => {
    const { id } = await create();
    await patch(id, { isActive: false, priceCents: 100 });
    await patch(id, { isActive: true, showOnline: true });
    expect(audits().map(({ action, changes }) => [action, changes])).toEqual([
      ['service.created', expect.anything()],
      ['service.deactivated', { isActive: { from: true, to: false } }],
      ['service.changed', { priceCents: { from: 18000, to: 100 } }],
      ['service.reactivated', { isActive: { from: false, to: true } }],
      ['service.changed', { showOnline: { from: false, to: true } }],
    ]);
  });

  it('virar consulta guarda o protocolo, que só o procedimento muda', async () => {
    const made = await create(procedure({ protocolSteps: [{ text: 'Um' }] }));
    const { id, protocol } = made;
    expect(fields(await patch(id, { kind: 'CONSULTATION' }))).toHaveProperty(
      'consultationKind',
    );
    const turned = await patch(id, {
      ...{ kind: 'CONSULTATION', consultationKind: 'OTHER' },
    });
    expect(view(turned)).toMatchObject({ consultationKind: 'OTHER', protocol });
    const refused = await putSteps(id, []);
    expect(outcome(refused)).toBe('400 VALIDATION_ERROR');
    expect(fields(refused)).toHaveProperty('steps');
    // De volta a procedimento, o tipo da consulta sai sozinho.
    const back = view(await patch(id, { kind: 'PROCEDURE' }));
    expect(back).toMatchObject({ consultationKind: null, protocol });
    expect(outcome(await putSteps(id, []))).toBe('200');
  });
});

describe('protocolo', () => {
  it('o passo mantém o id quando o texto ou a ordem mudam', async () => {
    const made = await create(
      procedure({ protocolSteps: [{ text: 'Um' }, { text: 'Dois' }] }),
    );
    const [one, two] = made.protocol?.steps ?? [];
    const res = await putSteps(made.id, [
      { id: two.id, text: 'Dois, mudado' },
      { id: one.id, text: 'Um' },
      ...[
        { id: one.id, text: 'Repetido' },
        { id: 'de-fora', text: 'Fora' },
      ],
      { text: 'Novo' },
    ]);
    const steps = view(res).protocol?.steps ?? [];
    expect(steps.slice(0, 2)).toEqual([
      ...[{ id: two.id, text: 'Dois, mudado' }, one],
    ]);
    expect(new Set(steps.map(({ id }) => id)).size).toBe(5);
    expect(steps.map(({ id }) => id)).not.toContain('de-fora');
    expect(audits().at(-1)).toMatchObject({
      action: 'service.protocol_changed',
      changes: {
        protocolSteps: {
          from: ['Um', 'Dois'],
          to: ['Dois, mudado', 'Um', 'Repetido', 'Fora', 'Novo'],
        },
      },
    });
  });

  it('os mesmos textos não mudam nada, e a lista vazia apaga', async () => {
    const { id, protocol } = await create(
      procedure({ protocolSteps: [{ text: 'Um' }] }),
    );
    expect(view(await putSteps(id, [{ text: ' Um ' }])).protocol).toEqual(
      protocol,
    );
    expect(actions()).toEqual(['service.created']);
    expect(view(await putSteps(id, [])).protocol).toBeNull();
    await putSteps(id, []);
    expect(actions()).toEqual(['service.created', 'service.protocol_changed']);
  });
});

describe('categorias', () => {
  const FACIAL = () => categoryOf(clinic.id, 1);
  const BODY = () => categoryOf(clinic.id, 2);

  it('muda só os nomes, e duas podem trocar entre si', async () => {
    const res = await rename([
      { id: FACIAL(), name: 'Corporal' },
      { id: BODY(), name: '  Facial ' },
    ]);
    const { categories } = res.body as unknown as ServicesView;
    expect(categories.slice(0, 2)).toEqual([
      { id: FACIAL(), name: 'Corporal' },
      { id: BODY(), name: 'Facial' },
    ]);
    expect(audits()).toMatchObject([
      {
        action: 'service.categories_renamed',
        changes: {
          categories: [
            { from: 'Facial', to: 'Corporal' },
            { from: 'Corporal', to: 'Facial' },
          ],
        },
      },
    ]);
    await rename([{ id: FACIAL(), name: 'Corporal' }]);
    await rename([]);
    expect(audits()).toHaveLength(1);
  });

  it('o nome repetido é recusado na categoria que mudou', async () => {
    const message = 'Já existe uma categoria com esse nome.';
    const res = await rename([{ id: BODY(), name: 'INJETAVEIS' }]);
    expect(outcome(res)).toBe('409 NAME_TAKEN');
    expect(fields(res)).toEqual({ [BODY()]: [message] });
    const both = await rename([
      ...[
        { id: FACIAL(), name: 'Rosto' },
        { id: BODY(), name: 'rosto' },
      ],
    ]);
    expect(fields(both)).toEqual({
      [FACIAL()]: [message],
      [BODY()]: [message],
    });
    expect(audits()).toEqual([]);
  });

  it('o nome vai de 1 a 40 letras, e a categoria é da clínica', async () => {
    const name = (text: string) => rename([{ id: FACIAL(), name: text }]);
    expect(outcome(await name('a'.repeat(40)))).toBe('200');
    for (const text of ['a'.repeat(41), ' ']) {
      expect(Object.keys(fields(await name(text)))).toEqual([
        'categories.0.name',
      ]);
    }
    const theirs = await rename([{ id: categoryOf(other.id), name: 'X' }]);
    expect(fields(theirs)).toEqual({
      categories: ['Esta categoria não está na lista.'],
    });
  });
});

it('o jeito de ver os serviços fica na conta', async () => {
  const session = async () =>
    ((await ana.get('/auth/session')).body as unknown as SessionView).user
      .servicesView;
  expect(await session()).toBe('CARDS');
  const res = await ana.patch('/account/preferences', {
    servicesView: 'TABLE',
  });
  expect(outcome(res)).toBe('204');
  expect(await session()).toBe('TABLE');
});
