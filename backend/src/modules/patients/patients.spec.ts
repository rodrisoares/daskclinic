import {
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { type Answer, Browser, outcome } from '../../test/auth/browser';
import type { AuthSession } from '../auth/auth-types';
import type { SessionView } from '../auth/session-view';
import { digitsOf } from './patient-queries';
import type { PatientsList, PatientView, Tag } from './patient-view';
import type { CreatePatientDto } from './patients.dto';
import { assertCanOptOut, PatientsService } from './patients.service';

const NOW = '2026-12-22T12:00:00.000Z';
const NOWHERE = '99999999-9999-4999-8999-999999999999';
const PHONE = '11993204410';
const [CPF_1, CPF_2, CPF_3] = ['31820495779', '40211833029', '25587011429'];
const ADULT = '1990-05-03';
const CHILD = '2015-05-03';
const FOR_MINORS = 'Obrigatório para menor de idade.';

let t: AuthApp;
let ana: Browser;
let clinic: { id: string };
let other: { id: string };
let plan: Record<string, unknown>;
let queryRaw: AuthApp['prisma']['$queryRaw'];
let ips = 0;

const enter = async (
  role: 'OWNER' | 'RECEPTION' | 'PROFESSIONAL' = 'OWNER',
  name = 'Ana Lima',
) => {
  const person = t.person();
  person.name = name;
  t.join(person.id, clinic.id, role);
  ips += 1;
  const browser = new Browser(t.app, `198.51.100.${ips}`);
  await browser.login(person.email, PASSWORD);
  return browser;
};
const view = ({ body }: Answer) => body as unknown as PatientView;
const post = (body: object, from = ana) =>
  from.post('/patients', {
    ...{ mode: 'FULL', name: 'Juliana Prado', phone: PHONE, ...body },
  });
const create = async (body: object = {}) => {
  const res = await post(body);
  expect(outcome(res)).toBe('200');
  return view(res);
};
const patch = (id: string, body: object, from = ana) =>
  from.patch(`/patients/${id}`, body);
const change = async (id: string, body: object) => {
  const res = await patch(id, body);
  expect(outcome(res)).toBe('200');
  return view(res);
};
const fields = ({ body }: Answer) =>
  body.error?.details.fields as Record<string, string[]>;
const guardian = (changes: object = {}) => ({
  ...{ name: 'Renata Dias', cpf: CPF_2, phone: '(11) 93345-7781' },
  ...{ relationship: 'MOTHER', ...changes },
});
const audits = () =>
  t.prisma.auditLog.rows.filter(({ action }) =>
    String(action).startsWith('patient'),
  );
const actions = () => audits().map(({ action }) => action);
const stored = (id: string) =>
  t.prisma.patient.rows.find((row) => row.id === id) as Record<string, unknown>;
const tagIds = (count = 1) =>
  t.prisma.patientTag.rows
    .filter(({ clinicId }) => clinicId === clinic.id)
    .slice(0, count)
    .map(({ id }) => id as string);

beforeAll(async () => {
  freezeClock();
  t = await createAuthApp();
  queryRaw = t.prisma.$queryRaw;
});
afterAll(async () => {
  await t.app.close();
  jest.useRealTimers();
});
beforeEach(async () => {
  jest.setSystemTime(new Date(NOW));
  t.prisma.$queryRaw = queryRaw;
  clinic = t.clinic('Clínica Modelo');
  other = t.clinic('Outra Clínica');
  t.prisma.auditLog.rows.length = 0;
  const priceTable = t.prisma.priceTable.put({
    ...{ number: 1, baseMonthlyCents: 7990, seatMonthlyCents: 2290 },
  });
  plan = t.prisma.subscription.put({
    ...{ clinicId: clinic.id, status: 'ACTIVE', cycle: 'MONTHLY', seats: 3 },
    priceTableId: priceTable.id,
  });
  ana = await enter();
});

describe('quem pode', () => {
  it('dono e recepção gravam, e quem só atende consulta', async () => {
    const { id } = await create();
    const recepcao = await enter('RECEPTION');
    const carla = await enter('PROFESSIONAL');
    const statuses = async (from: Browser) => {
      const [tag] = tagIds();
      const sent = [
        ...[await from.get('/patients'), await from.get(`/patients/${id}`)],
        await from.get('/patients/suggestions?search=ju'),
        await from.post('/patients/check', {}),
        ...[await post({}, from), await patch(id, {}, from)],
        await from.post(`/patients/${id}/deactivate`),
        await from.post(`/patients/${id}/reactivate`),
        await from.post('/patient-tags', { name: `Nova ${ips}` }),
        await from.patch(`/patient-tags/${tag}`, { name: 'VIP' }),
        await from.del(`/patient-tags/${NOWHERE}`),
      ];
      return sent.map(({ status }) => status);
    };
    expect(await statuses(carla)).toEqual([
      ...[200, 200, 200, 403, 403, 403, 403, 403, 403, 403, 403],
    ]);
    expect(await statuses(recepcao)).toEqual([
      ...[200, 200, 200, 200, 200, 200, 200, 200, 200, 403, 403],
    ]);
    expect((await statuses(ana)).slice(-2)).toEqual([200, 404]);
    expect((await new Browser(t.app).get('/patients')).status).toBe(401);
  });

  it('em somente leitura, vê e não grava', async () => {
    const { id } = await create();
    plan.status = 'READ_ONLY';
    expect(outcome(await ana.get('/patients'))).toBe('200');
    expect(outcome(await patch(id, { name: 'Ju Prado' }))).toBe(
      '403 CLINIC_READ_ONLY',
    );
  });

  it('as promoções têm a própria linha da matriz', () => {
    const auth = (level: string | null) =>
      ({
        permissions: level && { 'patients.promotions-opt-out': level },
      }) as unknown as AuthSession;
    expect(() => assertCanOptOut(auth('ALL'))).not.toThrow();
    expect(() => assertCanOptOut(auth('NONE'))).toThrow(/permissão/);
    expect(() => assertCanOptOut(auth(null))).toThrow(/permissão/);
  });

  it('no suporte, a saúde não é gravada', async () => {
    const service = t.app.get(PatientsService);
    const membership = { clinic: { id: clinic.id, timezone: 'UTC' } };
    const auth = { support: {}, active: membership } as unknown as AuthSession;
    const client = { ip: '', network: '', userAgent: '', deviceId: '' };
    for (const field of [
      ...['allergies', 'otherAllergies', 'contraindications'],
    ]) {
      const body = { mode: 'FULL', name: 'A B', [field]: null };
      await expect(
        service.create(auth, body as unknown as CreatePatientDto, client),
      ).rejects.toThrow(/fechado/);
      await expect(service.update(auth, NOWHERE, body, client)).rejects.toThrow(
        /fechado/,
      );
    }
  });
});

describe('o cadastro', () => {
  it('o rápido, só com o nome e o celular', async () => {
    const made = await create({ mode: 'QUICK', phone: '(11) 99320-4410' });
    expect(made).toMatchObject({
      ...{ name: 'Juliana Prado', phone: PHONE, contactPhone: PHONE },
      ...{ createdVia: 'QUICK', createdBy: 'Ana Lima', isActive: true },
      ...{ missing: ['CPF', 'BIRTH_DATE'], age: null, isMinor: false },
      ...{ guardian: null, promotions: null, birthday: null, tags: [] },
      health: { allergies: [], otherAllergies: null, contraindications: [] },
    });
    expect(stored(made.id).number).toBe(1);
    expect(stored((await create()).id).number).toBe(2);
    expect(audits()[0]).toMatchObject({
      ...{ action: 'patient.created', patientId: made.id, details: undefined },
      changes: undefined,
      personalChanges: {
        name: { from: null, to: 'Juliana Prado' },
        phone: { from: null, to: PHONE },
      },
    });
  });

  it('o completo, com tudo, e o que é pessoal só no lugar da anonimização', async () => {
    const made = await create({
      ...{ cpf: '318.204.957-79', birthDate: '1992-12-15', sex: 'FEMALE' },
      ...{ email: ' JU@Exemplo.com ', zipCode: '01310-100', notes: 'Oi' },
      ...{ address: 'Rua  A, 1', origin: 'REFERRAL', referredByName: 'Bia' },
      ...{ allergies: ['LATEX', 'LIDOCAINE', 'LATEX'], tagIds: tagIds(2) },
      ...{ otherAllergies: 'camarão', contraindications: ['DIABETES'] },
      noPromotions: true,
    });
    expect(made).toMatchObject({
      ...{ cpf: CPF_1, age: 34, sex: 'FEMALE', email: 'ju@exemplo.com' },
      ...{ zipCode: '01310100', address: 'Rua A, 1', notes: 'Oi' },
      ...{ missing: [], referredBy: { patientId: null, name: 'Bia' } },
      ...{
        noPromotions: true,
        promotions: { at: NOW, by: 'Ana Lima', via: null },
      },
      // É aniversariante do mês, mas não quer promoções.
      birthday: null,
      health: { allergies: ['LIDOCAINE', 'LATEX'], otherAllergies: 'camarão' },
    });
    expect(made.tags.map(({ name }) => name)).toEqual(['Harmonização', 'VIP']);
    const [{ changes, personalChanges }] = audits();
    expect(changes).toEqual({
      origin: { from: null, to: 'REFERRAL' },
      tags: { from: [], to: ['Harmonização', 'VIP'] },
      noPromotions: { from: null, to: true },
    });
    expect(Object.keys(personalChanges as object).sort()).toEqual([
      ...['address', 'allergies', 'birthDate', 'contraindications', 'cpf'],
      ...['email', 'name', 'notes', 'otherAllergies', 'phone', 'referredBy'],
      ...['sex', 'zipCode'],
    ]);
  });

  it('as mensagens de cada campo', async () => {
    const wrong = async (body: object) => fields(await post(body));
    const NAME = ['Escreva nome e sobrenome.'];
    for (const name of [null, '', 'Juliana', 5]) {
      expect(await wrong({ name })).toEqual({ name: NAME });
    }
    expect(await wrong({ name: undefined })).toEqual({ name: NAME });
    expect(await wrong({ name: `A ${'b'.repeat(119)}` })).toEqual({
      name: ['Máximo de 120 caracteres.'],
    });
    const PHONE_WRONG = ['Celular com DDD, por exemplo (11) 90000-0000.'];
    for (const phone of [null, '', '1133334444', 'abc', 5]) {
      expect(await wrong({ phone })).toEqual({ phone: PHONE_WRONG });
    }
    expect(await wrong({ cpf: '111.111.111-11' })).toEqual({
      cpf: ['CPF inválido. Confira os números.'],
    });
    for (const birthDate of [
      ...['2026-12-23', '1899-12-31', '2026-02-30', '0002-12-31', 'x'],
    ]) {
      expect(await wrong({ birthDate })).toEqual({
        birthDate: ['Data de nascimento inválida.'],
      });
    }
    // No fuso da clínica, ainda é dia 22.
    jest.setSystemTime(new Date('2026-12-23T01:00:00.000Z'));
    ana = await enter();
    expect(await wrong({ birthDate: '2026-12-23' })).toHaveProperty(
      'birthDate',
    );
    expect(await wrong({ zipCode: '123' })).toEqual({
      zipCode: ['O CEP tem 8 números.'],
    });
    expect(Object.keys(await wrong({ origin: 'ONLINE_BOOKING' }))).toEqual([
      'origin',
    ]);
    for (const body of [
      ...[{ email: 'x' }, { sex: 'X' }, { mode: 'X' }, { origin: 'X' }],
      ...[{ notes: 'a'.repeat(2001) }, { address: 'a'.repeat(201) }],
      ...[{ otherAllergies: 'a'.repeat(301) }, { allergies: ['X'] }],
      ...[{ contraindications: ['X'] }, { tagIds: Array(11).fill(NOWHERE) }],
      ...[{ noPromotions: null }, { tagIds: [NOWHERE] }],
    ]) {
      expect(Object.keys(await wrong(body))).toEqual(Object.keys(body));
    }
  });

  it('o CPF não se repete na clínica, nem com um inativo', async () => {
    const { id } = await create({ cpf: CPF_1 });
    await ana.post(`/patients/${id}/deactivate`);
    const res = await post({ cpf: CPF_1 });
    expect(outcome(res)).toBe('409 CONFLICT');
    expect(fields(res)).toEqual({ cpf: ['CPF já cadastrado.'] });
    const second = await create({ cpf: CPF_2 });
    expect(outcome(await patch(second.id, { cpf: CPF_1 }))).toBe(
      '409 CONFLICT',
    );
    // O próprio não conta.
    expect((await change(id, { cpf: null })).cpf).toBeNull();
    expect((await change(id, { cpf: CPF_1 })).cpf).toBe(CPF_1);
    t.prisma.patient.put({ clinicId: other.id, name: 'X Y', cpf: CPF_3 });
    expect((await create({ cpf: CPF_3 })).cpf).toBe(CPF_3);
  });

  it('confere o celular e o CPF antes de gravar', async () => {
    const { id } = await create({ cpf: CPF_1 });
    const check = async (body: object) =>
      (await ana.post('/patients/check', body)).body;
    const owner = { id, name: 'Juliana Prado', isActive: true };
    expect(await check({ phone: '(11) 99320-4410', cpf: CPF_1 })).toEqual({
      ...{ phoneOwners: [owner], cpfOwner: owner },
    });
    const nobody = { phoneOwners: [], cpfOwner: null };
    expect(await check({ phone: PHONE, cpf: CPF_1, exceptId: id })).toEqual(
      nobody,
    );
    expect(await check({ phone: '119', cpf: '318' })).toEqual(nobody);
    expect(await check({})).toEqual(nobody);
  });

  it('outra clínica, ou ninguém: não encontrado', async () => {
    const theirs = t.prisma.patient.put({ clinicId: other.id, name: 'X Y' });
    for (const id of [theirs.id as string, NOWHERE]) {
      const path = `/patients/${id}`;
      const res = await ana.get(path);
      expect(res.body.error?.message).toBe('Este paciente não foi encontrado.');
      expect((await patch(id, { name: 'A B' })).status).toBe(404);
      expect((await ana.post(`${path}/deactivate`)).status).toBe(404);
    }
    expect((await ana.get('/patients/x')).status).toBe(400);
  });
});

describe('a edição', () => {
  it('grava só o que mudou, e nada quando nada mudou', async () => {
    const { id } = await create({ email: 'a@b.com', tagIds: tagIds() });
    t.prisma.auditLog.rows.length = 0;
    await change(id, { name: 'Juliana Prado', tagIds: tagIds() });
    await change(id, { noPromotions: false });
    expect(audits()).toEqual([]);
    expect(await change(id, { email: null, tagIds: null })).toMatchObject({
      ...{ email: null, tags: [], phone: PHONE },
    });
    expect(audits()).toMatchObject([
      {
        ...{ action: 'patient.changed', patientId: id },
        changes: { tags: { from: ['VIP'], to: [] } },
        personalChanges: { email: { from: 'a@b.com', to: null } },
      },
    ]);
    // Só na criação.
    expect((await patch(id, { mode: 'FULL' })).status).toBe(400);
    expect(fields(await patch(id, { name: null }))).toHaveProperty('name');
  });

  it('quem indicou anda com a origem', async () => {
    const { id: friend } = await create({ name: 'Bia Reis' });
    const { id } = await create({
      ...{ origin: 'REFERRAL', referredByPatientId: friend },
    });
    expect(audits().at(-1)?.personalChanges).toMatchObject({
      referredBy: { from: null, to: { patientId: friend } },
    });
    expect((await ana.get(`/patients/${id}`)).body.referredBy).toEqual({
      ...{ patientId: friend, name: 'Bia Reis' },
    });
    const typed = await change(id, { referredByName: 'Caio' });
    expect(typed.referredBy).toEqual({ patientId: null, name: 'Caio' });
    const linked = await change(id, { referredByPatientId: friend });
    expect(linked.referredBy?.patientId).toBe(friend);
    expect((await change(id, { origin: 'GOOGLE' })).referredBy).toBeNull();
    for (const [body, field] of [
      [{ referredByName: 'Caio' }, 'referredByName'],
      [{ referredByPatientId: friend }, 'referredByPatientId'],
      [
        { referredByName: 'Caio', referredByPatientId: friend },
        'referredByName',
      ],
      ...[id, NOWHERE].map((referredByPatientId) => [
        { origin: 'REFERRAL', referredByPatientId },
        'referredByPatientId',
      ]),
    ] as [object, string][]) {
      expect(Object.keys(fields(await patch(id, body)))).toEqual([field]);
    }
  });

  it('"Agendamento online" fica em quem já tinha', async () => {
    const { id } = await create();
    expect(
      fields(await patch(id, { origin: 'ONLINE_BOOKING' })),
    ).toHaveProperty('origin');
    stored(id).origin = 'ONLINE_BOOKING';
    const kept = await change(id, { origin: 'ONLINE_BOOKING', notes: 'Oi' });
    expect(kept.origin).toBe('ONLINE_BOOKING');
  });

  it('"Nenhuma conhecida" exclui as outras alergias', async () => {
    for (const body of [
      { allergies: ['NONE_KNOWN', 'LATEX'] },
      { allergies: ['NONE_KNOWN'], otherAllergies: 'camarão' },
    ]) {
      expect(fields(await post(body))).toHaveProperty('allergies');
    }
    const { id } = await create({ otherAllergies: 'camarão' });
    const none = await change(id, { allergies: ['NONE_KNOWN'] });
    expect(none.health).toMatchObject({
      ...{ allergies: ['NONE_KNOWN'], otherAllergies: null },
    });
    const some = await change(id, { otherAllergies: 'kiwi' });
    expect(some.health).toMatchObject({
      ...{ allergies: [], otherAllergies: 'kiwi' },
    });
  });

  it('voltar a receber promoções pede a confirmação', async () => {
    const { id } = await create();
    t.prisma.auditLog.rows.length = 0;
    const out = await change(id, { noPromotions: true });
    expect(out.promotions).toEqual({ at: NOW, by: 'Ana Lima', via: null });
    for (const confirmedPromotions of [undefined, false]) {
      const res = await patch(id, { noPromotions: false, confirmedPromotions });
      expect(Object.keys(fields(res))).toEqual(['confirmedPromotions']);
    }
    const back = await change(id, {
      ...{ noPromotions: false, confirmedPromotions: true },
    });
    expect(back).toMatchObject({ noPromotions: false, promotions: null });
    expect(actions()).toEqual([
      ...['patient.promotions_opted_out', 'patient.promotions_opted_in'],
    ]);
    // Marcado pela própria pessoa, pelo link.
    Object.assign(stored(id), {
      ...{ noPromotions: true, noPromotionsAt: new Date(NOW) },
    });
    const seen = view(await ana.get(`/patients/${id}`));
    expect(seen.promotions).toEqual({ at: NOW, by: null, via: null });
  });

  it('guarda como a pessoa pediu para não receber', async () => {
    const { id } = await create();
    t.prisma.auditLog.rows.length = 0;
    const body = { noPromotions: true, promotionsVia: 'WHATSAPP' };
    expect((await change(id, body)).promotions?.via).toBe('WHATSAPP');
    // Já marcado: nada muda, nem o jeito.
    const again = { ...body, promotionsVia: 'PHONE' };
    expect((await change(id, again)).promotions?.via).toBe('WHATSAPP');
    expect(audits()).toMatchObject([{ details: { via: 'WHATSAPP' } }]);
    await change(id, { noPromotions: false, confirmedPromotions: true });
    expect(stored(id).noPromotionsVia).toBeNull();
    const wrong = await patch(id, { noPromotions: true, promotionsVia: 'X' });
    expect(Object.keys(fields(wrong))).toEqual(['promotionsVia']);
    expect((await post({ promotionsVia: 'PHONE' })).status).toBe(400);
  });

  it('diz quem mudou as observações, menos a quem só consulta', async () => {
    const { id, notesEdited } = await create({ notes: 'Prefere a manhã' });
    expect(notesEdited).toBeNull();
    const same = await change(id, { notes: 'Prefere a manhã', sex: 'OTHER' });
    expect(same.notesEdited).toBeNull();
    const seen = await change(id, { notes: 'Prefere a tarde' });
    expect(seen.notesEdited).toEqual({ at: NOW, by: 'Ana Lima' });
    const carla = await enter('PROFESSIONAL', 'Carla Souza');
    expect(view(await carla.get(`/patients/${id}`))).toMatchObject({
      ...{ notes: 'Prefere a tarde', notesEdited: null },
    });
    // O acesso de suporte não tem autor.
    Object.assign(stored(id), { notesEditedById: null });
    expect(view(await ana.get(`/patients/${id}`)).notesEdited).toEqual({
      ...{ at: NOW, by: null },
    });
  });

  it('mostra quem veio por indicação', async () => {
    const { id, referrals } = await create();
    expect(referrals).toEqual([]);
    const friend = await create({
      ...{ name: 'Bia Reis', origin: 'REFERRAL', referredByPatientId: id },
    });
    expect(view(await ana.get(`/patients/${id}`)).referrals).toEqual([
      { id: friend.id, name: 'Bia Reis', isActive: true, createdAt: NOW },
    ]);
  });

  it('lista as etiquetas, também para quem só consulta', async () => {
    const carla = await enter('PROFESSIONAL', 'Carla Souza');
    for (const browser of [ana, carla]) {
      const { body } = await browser.get('/patient-tags');
      expect((body as unknown as { tags: Tag[] }).tags).toHaveLength(5);
    }
  });

  it('desativar e reativar, sem repetir o registro', async () => {
    const { id } = await create();
    t.prisma.auditLog.rows.length = 0;
    const send = async (action: string) =>
      view(await ana.post(`/patients/${id}/${action}`)).isActive;
    expect(await send('reactivate')).toBe(true);
    expect([await send('deactivate'), await send('deactivate')]).toEqual([
      ...[false, false],
    ]);
    expect(stored(id).deactivatedAt).toEqual(new Date(NOW));
    expect(await send('reactivate')).toBe(true);
    expect(stored(id).deactivatedAt).toBeNull();
    expect(actions()).toEqual(['patient.deactivated', 'patient.reactivated']);
  });
});

describe('o menor de idade', () => {
  const minor = (changes: object = {}) => ({
    ...{ name: 'Manuela Dias', birthDate: CHILD, phone: null, ...changes },
  });
  const current = () =>
    t.prisma.patientGuardian.rows.filter(({ endedAt }) => !endedAt);

  it('o novo precisa do responsável, com cada campo', async () => {
    for (const body of [{}, { guardian: null }, { mode: 'QUICK' }]) {
      expect(fields(await post(minor(body)))).toEqual({
        ...{ 'guardian.name': [FOR_MINORS], 'guardian.cpf': [FOR_MINORS] },
        'guardian.phone': [FOR_MINORS],
        'guardian.relationship': ['Obrigatório.'],
      });
    }
    const empty = { name: ' ', cpf: '', phone: null, relationship: null };
    expect(fields(await post(minor({ guardian: empty })))).toEqual({
      ...{ 'guardian.name': [FOR_MINORS], 'guardian.cpf': [FOR_MINORS] },
      'guardian.phone': [FOR_MINORS],
      'guardian.relationship': ['Obrigatório.'],
    });
    const wrong = guardian({ cpf: '123', phone: '1' });
    expect(fields(await post(minor({ guardian: wrong })))).toEqual({
      'guardian.cpf': ['CPF inválido.'],
      'guardian.phone': ['Celular com DDD, por exemplo (11) 90000-0000.'],
    });
    const same = minor({ cpf: CPF_2, guardian: guardian() });
    expect(Object.keys(fields(await post(same)))).toEqual(['guardian.cpf']);
  });

  it('com o responsável, o celular próprio é opcional', async () => {
    const made = await create(minor({ guardian: guardian() }));
    expect(made).toMatchObject({
      ...{ isMinor: true, phone: null, contactPhone: '11933457781' },
      ...{ missing: ['CPF'], age: 11 },
      guardian: {
        ...{ name: 'Renata Dias', cpf: CPF_2, phone: '11933457781' },
        ...{ relationship: 'MOTHER', patientId: null },
      },
    });
    expect(audits()[0].personalChanges).toMatchObject({
      guardian: { from: null, to: { cpf: CPF_2 } },
    });
    // Sem mexer no responsável, a edição passa, mas não dá para tirá-lo.
    expect((await change(made.id, { notes: 'Oi' })).guardian).not.toBeNull();
    const removed = await patch(made.id, { guardian: null });
    expect(fields(removed)).toHaveProperty(['guardian.name']);
    expect(Object.keys(fields(await patch(made.id, { cpf: CPF_2 })))).toEqual([
      'cpf',
    ]);
  });

  it('o cadastro que já existia pode seguir sem o responsável', async () => {
    const { id } = await create({ mode: 'QUICK' });
    const dated = await change(id, { birthDate: CHILD });
    expect(dated).toMatchObject({
      ...{ isMinor: true, guardian: null, missing: ['CPF', 'GUARDIAN'] },
    });
    // O celular próprio continua obrigatório.
    expect(Object.keys(fields(await patch(id, { phone: null })))).toEqual([
      'phone',
    ]);
    const done = await change(id, { phone: null, guardian: guardian() });
    expect(done).toMatchObject({ phone: null, missing: ['CPF'] });
  });

  it('no maior de idade, o responsável é ignorado', async () => {
    const made = await create({ birthDate: ADULT, guardian: guardian() });
    expect(made.guardian).toBeNull();
    expect(t.prisma.patientGuardian.rows).not.toContainEqual(
      expect.objectContaining({ patientId: made.id }),
    );
  });

  it('outro CPF é outra pessoa, e a data de maior de idade encerra', async () => {
    const { id } = await create(minor({ guardian: guardian() }));
    const before = current().length;
    await change(id, { guardian: guardian({ name: 'Renata Melo' }) });
    expect(current()).toHaveLength(before);
    await change(id, { guardian: guardian({ name: 'João', cpf: CPF_3 }) });
    const mine = () =>
      t.prisma.patientGuardian.rows
        .filter(({ patientId }) => patientId === id)
        .map(({ name, endedAt }) => [name, endedAt !== null]);
    expect(mine()).toEqual([
      ...[
        ['Renata Melo', true],
        ['João', false],
      ],
    ]);
    t.prisma.auditLog.rows.length = 0;
    await change(id, { guardian: guardian({ name: 'João', cpf: CPF_3 }) });
    expect(audits()).toEqual([]);

    // Sem celular próprio, não fica maior de idade.
    expect(fields(await patch(id, { birthDate: ADULT }))).toHaveProperty(
      'phone',
    );
    const adult = await change(id, { birthDate: ADULT, phone: PHONE });
    expect(adult).toMatchObject({ isMinor: false, guardian: null });
    expect(mine().every(([, ended]) => ended)).toBe(true);
  });

  it('quem faz 18 anos guarda o responsável no histórico', async () => {
    const { id } = await create(
      minor({ birthDate: '2009-01-02', phone: PHONE, guardian: guardian() }),
    );
    jest.setSystemTime(new Date('2027-01-03T12:00:00.000Z'));
    ana = await enter();
    expect(await change(id, { notes: 'Oi' })).toMatchObject({
      ...{ isMinor: false, guardian: null, age: 18, missing: ['CPF'] },
    });
    expect(current().some(({ patientId }) => patientId === id)).toBe(true);
  });

  it('o responsável que já é paciente: ativo, maior e desta clínica', async () => {
    const mother = await create({
      ...{ name: 'Renata Dias', cpf: CPF_1, birthDate: '1982-02-02' },
    });
    const noDate = await create({ name: 'Sem Data' });
    const theirs = t.prisma.patient.put({
      ...{ clinicId: other.id, name: 'X Y', birthDate: new Date(0) },
    });
    const link = (patientId: string) =>
      minor({ guardian: guardian({ patientId }) });
    for (const patientId of [noDate.id, theirs.id as string, NOWHERE]) {
      expect(Object.keys(fields(await post(link(patientId))))).toEqual([
        'guardian.patientId',
      ]);
    }
    const child = await create(link(mother.id));
    expect(child.guardian).toMatchObject({ cpf: CPF_1, patientId: mother.id });
    const own = { guardian: guardian({ patientId: child.id }) };
    expect(fields(await patch(child.id, own))).toHaveProperty([
      'guardian.patientId',
    ]);
    expect(view(await ana.get(`/patients/${mother.id}`)).guardianOf).toEqual([
      'Manuela Dias',
    ]);

    // Quem já era responsável continua, mesmo inativo.
    await ana.post(`/patients/${mother.id}/deactivate`);
    const kept = await change(child.id, {
      ...{
        guardian: guardian({ patientId: mother.id, relationship: 'OTHER' }),
      },
    });
    expect(kept.guardian?.relationship).toBe('OTHER');

    // O que ele esvazia no próprio cadastro não some do menor.
    t.prisma.auditLog.rows.length = 0;
    await change(mother.id, { cpf: null });
    expect(actions()).toEqual(['patient.changed']);
    await change(mother.id, { name: 'Renata Melo' });
    expect(audits().slice(1)).toMatchObject([
      { patientId: mother.id },
      { patientId: child.id, details: { because: 'guardian_changed' } },
    ]);
    expect(view(await ana.get(`/patients/${child.id}`)).guardian).toMatchObject(
      { name: 'Renata Melo', cpf: CPF_1 },
    );
  });
});

describe('a lista e as sugestões', () => {
  /** O que o banco responderia a cada consulta. */
  const answer = (answers: [string, unknown[]][]) => {
    const sent: string[] = [];
    t.prisma.$queryRaw = (sql, names) => {
      const text = sql?.join('?') ?? '';
      sent.push(text);
      const found = answers.find(([mark]) => text.includes(mark));
      return found ? Promise.resolve(found[1]) : queryRaw(sql, names);
    };
    return sent;
  };
  const list = async (query = '', from = ana) => {
    const res = await from.get(`/patients${query}`);
    expect(outcome(res)).toBe('200');
    return res.body as unknown as PatientsList;
  };

  it('monta as linhas na ordem do banco, com os duplicados', async () => {
    const one = await create({ cpf: CPF_1, birthDate: '1990-12-05' });
    const two = await create({ name: 'Bia Reis', tagIds: tagIds() });
    const counts = { active: 60, inactive: 1, incomplete: 2, birthdays: 3 };
    const first = {
      ...{ ownName: 'Bia Reis', name: 'Juliana Prado', reason: 'PHONE' },
      ...{ phone: PHONE, count: 4 },
    };
    answer([
      ['AS total', [{ total: 60 }]],
      ['SELECT p."id" FROM', [{ id: two.id }, { id: one.id }]],
      ['AS active', [counts]],
      ['OVER ()', [first]],
      [
        'SELECT d."patientId"',
        ['X Y', 'Z W'].map((name) => ({
          ...{ patientId: two.id, id: NOWHERE, name, reason: 'PHONE' },
        })),
      ],
    ]);
    const body = await list('?page=9');
    expect(body).toMatchObject({
      ...{ page: 2, pageSize: 50, total: 60, month: 12 },
      summary: {
        ...counts,
        duplicates: {
          count: 4,
          first: {
            ...{ names: ['Bia Reis', 'Juliana Prado'], reason: 'PHONE' },
            phone: PHONE,
          },
        },
      },
    });
    expect(body.patients).toMatchObject([
      { name: 'Bia Reis', duplicates: [{ name: 'X Y' }, { name: 'Z W' }] },
      { name: 'Juliana Prado', duplicates: [], birthday: '05/12' },
    ]);
    // O CPF do responsável e os dados do cadastro inteiro ficam fora da lista.
    expect(body.patients[0]).not.toHaveProperty('notes');
    expect(body.tags).toHaveLength(5);
    expect(body.tags.at(-1)).toMatchObject({ name: 'VIP', patients: 1 });

    const recepcao = await enter('RECEPTION');
    expect((await list('', recepcao)).summary.duplicates).toBeNull();
  });

  it('sem ninguém, tudo zerado, em todas as colunas e filtros', async () => {
    const queries = [
      ...['', '?situation=INACTIVE', '?situation=ALL&incomplete=true'],
      ...['?birthdays=true&noPromotions=true', '?origin=GOOGLE', '?search='],
      ...[`?tagId=${NOWHERE}`, '?search=ana', '?search=119932', '?search=11'],
      '?incomplete=false',
      ...['phone', 'cpf', 'age', 'origin', 'tags', 'createdAt', 'missing'].map(
        (sort) => `?sort=${sort}&direction=desc`,
      ),
    ];
    for (const query of queries) {
      expect(await list(query)).toMatchObject({
        ...{ page: 1, total: 0, patients: [] },
        summary: { active: 0, duplicates: { count: 0, first: null } },
      });
    }
    for (const query of [
      ...['sort=x', 'direction=x', 'situation=x', 'page=0', 'page=x'],
      ...['origin=x', 'tagId=x', 'incomplete=x', 'outro=1'],
      `search=${'a'.repeat(121)}`,
    ]) {
      expect((await ana.get(`/patients?${query}`)).status).toBe(400);
    }
  });

  it('as sugestões curtas nem vão ao banco', async () => {
    const row = {
      ...{ id: NOWHERE, name: 'Ana Reis', contactPhone: PHONE, cpf: null },
      ...{ birthDate: '1990-12-23', isActive: true },
    };
    const sent = answer([['"contactPhone"', [row]]]);
    const suggest = async (query: string) =>
      (await ana.get(`/patients/suggestions?${query}`)).body.patients;
    const asked = () => sent.filter((sql) => sql.includes('contactPhone'));
    for (const query of ['', 'search=a', 'search=11', 'search=(1)']) {
      expect(await suggest(query)).toEqual([]);
    }
    expect(asked()).toEqual([]);
    const { birthDate: _birthDate, ...found } = row;
    expect(
      await suggest(`search=an&adultsOnly=true&exceptId=${NOWHERE}`),
    ).toEqual([{ ...found, age: 35 }]);
    expect(await suggest('search=119')).toHaveLength(1);
    expect(asked()).toHaveLength(2);
  });

  it('só números e a pontuação deles são um número', () => {
    expect(digitsOf('318.204-9')).toBe('3182049');
    expect(digitsOf('+55 (11) 9')).toBe('55119');
    expect([digitsOf('ana 318'), digitsOf('%')]).toEqual([null, null]);
  });
});

describe('as etiquetas', () => {
  const make = (name: string) => ana.post('/patient-tags', { name });
  const tagsOf = ({ body }: Answer) => body.tags as Tag[];

  it('cria, muda o nome e apaga de todos', async () => {
    const made = await make(' Laser  CO2 ');
    const tag = made.body.tag as { id: string; name: string };
    expect(tag.name).toBe('Laser CO2');
    expect(tagsOf(made)).toHaveLength(6);
    const { id } = await create({ tagIds: [tag.id] });
    const path = `/patient-tags/${tag.id}`;
    // Mudar só a caixa do próprio nome pode.
    const renamed = await ana.patch(path, { name: 'LASER CO2' });
    expect(tagsOf(renamed)).toContainEqual({
      ...{ id: tag.id, name: 'LASER CO2', patients: 1 },
    });
    await ana.patch(path, { name: 'LASER CO2' });
    expect(tagsOf(await ana.del(path))).toHaveLength(5);
    expect(view(await ana.get(`/patients/${id}`)).tags).toEqual([]);
    expect(
      audits().filter(({ action }) => action !== 'patient.created'),
    ).toMatchObject([
      { action: 'patient_tag.created', details: { name: 'Laser CO2' } },
      {
        action: 'patient_tag.renamed',
        changes: { name: { from: 'Laser CO2', to: 'LASER CO2' } },
      },
      { action: 'patient_tag.deleted', details: { patients: 1 } },
    ]);
    expect(outcome(await ana.patch(path, { name: 'X' }))).toBe('404 NOT_FOUND');
  });

  it('o nome é único e vai até 30 letras, e a clínica tem até 50', async () => {
    const taken = await make('pos-operatorio');
    expect(outcome(taken)).toBe('409 NAME_TAKEN');
    expect(fields(taken)).toEqual({
      name: ['Já existe uma etiqueta com esse nome.'],
    });
    const [vip] = tagIds();
    const res = await ana.patch(`/patient-tags/${vip}`, { name: 'corporal' });
    expect(outcome(res)).toBe('409 NAME_TAKEN');
    expect(outcome(await make('a'.repeat(30)))).toBe('200');
    for (const name of ['a'.repeat(31), ' ']) {
      expect(outcome(await make(name))).toBe('400 VALIDATION_ERROR');
    }
    for (let n = 6; n < 50; n += 1) {
      t.prisma.patientTag.put({ clinicId: clinic.id, name: `Etiqueta ${n}` });
    }
    const full = await make('Mais uma');
    expect(outcome(full)).toBe('409 CONFLICT');
    expect(fields(full)).toEqual({ name: ['A clínica já tem 50 etiquetas.'] });
  });
});

it('o jeito de ver os pacientes fica na conta', async () => {
  const session = async () =>
    ((await ana.get('/auth/session')).body as unknown as SessionView).user
      .patientsView;
  expect(await session()).toBe('TABLE');
  const save = (patientsView: string) =>
    ana.patch('/account/preferences', { patientsView });
  expect(outcome(await save('PREVIEW'))).toBe('204');
  expect(await session()).toBe('PREVIEW');
  expect(outcome(await save('CARDS'))).toBe('400 VALIDATION_ERROR');
});
