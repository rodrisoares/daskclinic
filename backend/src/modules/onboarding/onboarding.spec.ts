import {
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { type Answer, Browser, outcome } from '../../test/auth/browser';
import type { SessionView } from '../auth/session-view';
import { INITIAL_HOURS } from '../clinic-settings/initial-settings';
import { SERVICE_COLORS } from '../services/services.dto';
import type { OnboardingView } from './onboarding-view.service';
import { ServicesService } from '../services/services.service';
import { TeamService } from '../team/team.service';
import { detailsOf, SUGGESTIONS } from './suggestions';

let t: AuthApp;
let ana: Browser;
let clinic: { id: string };
let plan: Record<string, unknown>;
let ips = 0;

const enter = async (
  role: 'OWNER' | 'RECEPTION' | 'PROFESSIONAL' = 'OWNER',
  isHolder = role === 'OWNER',
) => {
  const person = t.person();
  t.join(person.id, clinic.id, role).isHolder = isHolder;
  ips += 1;
  const browser = new Browser(t.app, `198.51.100.${ips}`);
  await browser.login(person.email, PASSWORD);
  return browser;
};
const row = () => t.prisma.clinic.rows[0];
const get = async (from = ana) =>
  (await from.get('/onboarding')).body as unknown as OnboardingView;
const put = (step: string, body: object, from = ana) =>
  from.send('PUT', `/onboarding/${step}`, body);
const saved = (answer: Answer) => {
  expect(outcome(answer)).toBe('200');
  return answer.body as unknown as OnboardingView;
};
const fields = ({ body }: Answer) => body.error?.details.fields;
const attending = (changes: object = {}) => ({
  ...{ alsoAttends: true, displayName: 'Dra. Ana Lima' },
  ...{ specialty: 'Harmonização facial', color: '#1976D2', ...changes },
});
/** A lista como a tela a manda, com as sugestões do tipo. */
const suggested = (type: keyof typeof SUGGESTIONS = 'FACIAL_HARMONIZATION') =>
  SUGGESTIONS[type].map(({ key, showOnline: _, ...rest }) => ({
    ...rest,
    suggestion: key,
  }));
const profile = () => t.prisma.professionalProfile.rows[0];
const services = () => t.prisma.service.rows;
const serviceNamed = (name: string) =>
  services().find((item) => item.name === name) as Record<string, unknown>;
const invite = (people: object[], from = ana) =>
  from.post('/onboarding/invites', { people });
const person = (name: string, role = 'PROFESSIONAL') => ({
  ...{ name, role, email: `${name.toLowerCase()}@exemplo.com` },
});

beforeEach(async () => {
  freezeClock();
  ips = 0;
  t = await createAuthApp();
  clinic = t.clinic('Clínica Modelo');
  for (const hours of INITIAL_HOURS) {
    t.prisma.businessHours.put({ clinicId: clinic.id, ...hours });
  }
  const prices = t.prisma.priceTable.put({
    ...{ baseMonthlyCents: 7990, seatMonthlyCents: 2290 },
    ...{ semiannualDiscountPct: 10, annualDiscountPct: 20 },
  });
  plan = t.prisma.subscription.put({
    ...{ clinicId: clinic.id, priceTableId: prices.id, status: 'TRIAL' },
    ...{ cycle: 'MONTHLY', seats: 3 },
  });
  ana = await enter();
}, 20_000);
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
});

describe('quem faz', () => {
  it('só quem é titular, e a sessão só a essa pessoa diz onde parou', async () => {
    const others = [
      await enter('OWNER', false),
      await enter('RECEPTION'),
      await enter('PROFESSIONAL'),
    ];
    for (const browser of others) {
      expect(outcome(await browser.get('/onboarding'))).toBe('403 FORBIDDEN');
      expect(outcome(await put('type', { type: 'BODY' }, browser))).toBe(
        '403 FORBIDDEN',
      );
      const { body } = await browser.get('/auth/session');
      expect(
        (body as unknown as SessionView).clinics[0].onboardingStep,
      ).toBeNull();
    }
    const { body } = await ana.get('/auth/session');
    expect((body as unknown as SessionView).clinics[0].onboardingStep).toBe(1);
  });

  it('em somente leitura, vê e não grava', async () => {
    Object.assign(plan, {
      ...{ status: 'READ_ONLY', readOnlyReason: 'TRIAL_ENDED' },
      readOnlySince: new Date(),
    });
    expect((await get()).step).toBe(1);
    expect(outcome(await put('type', { type: 'BODY' }))).toBe(
      '403 CLINIC_READ_ONLY',
    );
  });
});

describe('o que a tela recebe', () => {
  it('uma clínica nova', async () => {
    const view = await get();
    expect(view).toMatchObject({
      ...{ step: 1, isCompleted: false, services: [], invites: [] },
      clinic: { name: 'Clínica Modelo', instagram: null },
      attending: {
        ...{ alsoAttends: false, displayName: 'Ana Lima' },
        ...{ specialty: null, color: '#D6457A' },
      },
      seats: {
        ...{ total: 3, initial: 3, others: [], isTrial: true },
        ...{ monthlyCents: 12570, seatMonthlyCents: 2290 },
        chosenAtSignup: true,
      },
    });
    expect(view.week.map(({ periods }) => periods.length)).toEqual([
      1, 1, 1, 1, 1, 0, 0,
    ]);
    expect(Object.keys(view.suggestions)).toHaveLength(7);
  });

  it('as vagas: as de antes, quem as ocupa e quem criou a clínica', async () => {
    row().createdById = 'equipe';
    t.prisma.seatChange.put({
      ...{ clinicId: clinic.id, fromSeats: 1, toSeats: 3 },
    });
    await enter('PROFESSIONAL');
    await enter('RECEPTION');
    await invite([person('Carla'), person('Lucas', 'RECEPTION')]);
    const { seats, invites } = await get();
    expect(seats).toMatchObject({
      ...{ initial: 1, chosenAtSignup: false, others: ['Ana Lima', 'Carla'] },
    });
    expect(invites.map(({ name, role }) => [name, role])).toEqual([
      ['Carla', 'PROFESSIONAL'],
      ['Lucas', 'RECEPTION'],
    ]);
  });
});

describe('tipo e dados', () => {
  it('cada passo salva e avança, e voltar não perde o lugar', async () => {
    expect(saved(await put('type', { type: 'BODY' })).step).toBe(2);
    const view = saved(
      await put('clinic', {
        ...{ name: 'Clínica Nova', instagram: '@ClinicaNova' },
        phone: '(11) 91234-5678',
      }),
    );
    expect(view).toMatchObject({
      step: 3,
      clinic: {
        ...{ name: 'Clínica Nova', type: 'BODY', phone: '11912345678' },
        instagram: 'clinicanova',
      },
    });
    expect(saved(await put('type', { type: 'OTHER' })).step).toBe(3);
  });

  it.each([
    ['https://www.instagram.com/clinica.nova/?hl=pt', 'clinica.nova'],
    ['instagram.com/Clinica_Nova', 'clinica_nova'],
    [' @clinica ', 'clinica'],
    ['', null],
  ])('o Instagram aceita "%s"', async (typed, expected) => {
    const { clinic: after } = saved(await put('clinic', { instagram: typed }));
    expect(after.instagram).toBe(expected);
  });

  it('recusa o que não serve', async () => {
    expect(fields(await put('type', { type: 'X' }))).toEqual({
      type: ['Escolha o tipo da clínica.'],
    });
    expect(fields(await put('clinic', { instagram: 'clínica nova' }))).toEqual({
      instagram: [
        'Digite o nome de usuário do Instagram, como @clinicamodelo.',
      ],
    });
    expect(row().onboardingStep).toBe(1);
  });
});

describe('você também atende?', () => {
  it('sim: o perfil já fica pronto para atender', async () => {
    const view = saved(await put('attending', attending()));
    expect(view).toMatchObject({
      step: 5,
      attending: {
        ...{ alsoAttends: true, displayName: 'Dra. Ana Lima' },
        ...{ specialty: 'Harmonização facial', color: '#1976D2' },
      },
    });
    expect(profile()).toMatchObject({ isActive: true, showOnline: true });
    expect(
      t.prisma.workSchedule.rows.map(({ weekday, opensAt, closesAt }) => ({
        ...{ weekday, opensAt, closesAt },
      })),
    ).toEqual(INITIAL_HOURS);
  });

  it('a especialidade é opcional', async () => {
    const { specialty: _, ...rest } = attending();
    const view = saved(await put('attending', rest));
    expect(view.attending.specialty).toBeNull();
  });

  it('não: sem perfil, sem vaga, e o passo segue', async () => {
    expect(saved(await put('attending', { alsoAttends: false }))).toMatchObject(
      { step: 5, attending: { alsoAttends: false } },
    );
    expect(t.prisma.professionalProfile.rows).toEqual([]);
  });

  it('a grade acompanha o horário da clínica enquanto for igual a ele', async () => {
    await put('attending', attending());
    const hours = (opensAt: string, closesAt: string) => ({
      week: [{ weekday: 1, periods: [{ opensAt, closesAt }] }],
    });
    const monday = () =>
      t.prisma.workSchedule.rows
        .filter(({ weekday }) => weekday === 1)
        .map(({ opensAt, closesAt }) => [opensAt, closesAt]);
    expect(saved(await put('hours', hours('07:00', '20:00'))).step).toBe(5);
    expect(monday()).toEqual([['07:00', '20:00']]);
    // A pessoa mudou a grade: dali em diante, só é cortada.
    Object.assign(
      t.prisma.workSchedule.rows.find(({ weekday }) => weekday === 1) as object,
      { opensAt: '10:00' },
    );
    await put('hours', hours('06:00', '12:00'));
    expect(monday()).toEqual([['10:00', '12:00']]);
  });

  it('salvar de novo não põe de volta no link quem saiu dele', async () => {
    await put('attending', attending());
    profile().showOnline = false;
    await put('attending', attending({ displayName: 'Ana' }));
    expect(profile()).toMatchObject({ showOnline: false, displayName: 'Ana' });
  });

  it('desligar e ligar depois dos serviços: volta com todos', async () => {
    await put('attending', { alsoAttends: false });
    await put('services', { services: suggested() });
    expect(t.prisma.professionalService.rows).toEqual([]);
    await put('attending', attending());
    expect(t.prisma.professionalService.rows).toHaveLength(5);
  });

  it('recusa sem nome, com outra cor e sem vaga livre', async () => {
    expect(
      fields(await put('attending', attending({ displayName: ' ' }))),
    ).toEqual({
      displayName: ['Digite como você quer aparecer na agenda e no link.'],
    });
    expect(
      fields(await put('attending', attending({ color: '#000000' }))),
    ).toEqual({ color: ['Escolha uma das cores.'] });
    plan.seats = 1;
    await invite([person('Carla')]);
    expect(outcome(await put('attending', attending()))).toBe(
      '409 NO_FREE_SEAT',
    );
  });
});

describe('serviços', () => {
  it('os marcados entram no link, com preço e com quem atende', async () => {
    await put('attending', attending());
    const list = suggested();
    list[1].isOffered = false;
    const added = {
      ...{ name: 'Massagem', durationMinutes: 40, priceCents: 9000 },
      isOffered: true,
    };
    const view = saved(await put('services', { services: [...list, added] }));
    expect(view.step).toBe(6);
    expect(view.services.map(({ name }) => name)).toEqual([
      ...['Avaliação facial', 'Preenchimento labial'],
      ...['Bioestimulador de colágeno', 'Retorno', 'Massagem'],
    ]);
    const categories = new Map(
      t.prisma.serviceCategory.rows.map(({ id, name }) => [id, name]),
    );
    expect(
      services().map((item) => [
        categories.get(item.categoryId),
        item.kind,
        item.consultationKind,
        item.showOnline,
        item.showPriceOnline,
      ]),
    ).toEqual([
      ['Facial', 'CONSULTATION', 'EVALUATION', true, true],
      ['Injetáveis', 'PROCEDURE', null, true, true],
      ['Injetáveis', 'PROCEDURE', null, true, true],
      ['Facial', 'CONSULTATION', 'RETURN', false, true],
      ['Outros', 'PROCEDURE', null, true, true],
    ]);
    expect(t.prisma.professionalService.rows).toHaveLength(5);
  });

  it('desmarcar o que já existe inativa, e marcar de novo põe no link', async () => {
    const first = saved(await put('services', { services: suggested() }));
    const again = (isOffered: boolean) => ({
      services: first.services.map(
        ({ isActive: _, showOnline: _s, ...item }) => ({
          ...{ ...item, isOffered },
          priceCents: item.priceCents + 100,
        }),
      ),
    });
    const off = saved(await put('services', again(false)));
    expect(off.services.every(({ isActive }) => !isActive)).toBe(true);
    // Só o retorno não volta ao link.
    expect(off.services.map(({ showOnline }) => showOnline)).toEqual([
      ...[true, true, true, true, false],
    ]);
    expect(services()).toHaveLength(5);
    expect(serviceNamed('Retorno').priceCents).toBe(100);
    await put('services', again(true));
    expect(serviceNamed('Toxina botulínica')).toMatchObject({
      ...{ isActive: true, showOnline: true, showPriceOnline: true },
    });
    expect(serviceNamed('Retorno')).toMatchObject({
      ...{ isActive: true, showOnline: false },
    });
  });

  it('o erro fica na linha do serviço', async () => {
    const [one, two] = suggested();
    expect(
      fields(
        await put('services', {
          services: [one, { ...two, name: 'avaliacao FACIAL' }],
        }),
      ),
    ).toEqual({ 'services.1.name': ['Já existe um serviço com esse nome.'] });
    expect(row().onboardingStep).toBe(1);
    const ids = saved(await put('services', { services: [two] })).services;
    Object.assign(services().at(-1) as object, {
      ...{ waitStartMinutes: 20, waitDurationMinutes: 20 },
    });
    expect(
      fields(
        await put('services', {
          services: [
            {
              ...{ id: ids.at(-1)?.id, name: two.name, isOffered: true },
              ...{ durationMinutes: 30, priceCents: 0 },
            },
          ],
        }),
      ),
    ).toEqual({
      'services.0.durationMinutes': [
        'A espera precisa caber na duração do atendimento.',
      ],
    });
  });

  it('uma falha nossa não vira erro de uma linha', async () => {
    jest
      .spyOn(t.app.get(ServicesService), 'createWithin')
      .mockRejectedValueOnce(new Error('caiu'));
    const answer = await put('services', { services: suggested() });
    expect(outcome(answer)).toBe('500 INTERNAL_ERROR');
    expect(row().onboardingStep).toBe(1);
  });

  it('um serviço que não é daqui', async () => {
    const [one] = suggested();
    const id = '99999999-9999-4999-8999-999999999999';
    expect(outcome(await put('services', { services: [{ ...one, id }] }))).toBe(
      '404 NOT_FOUND',
    );
  });
});

describe('convites', () => {
  it('saem todos juntos', async () => {
    const view = saved(
      await invite([
        ...[person('Carla'), person('Lucas', 'RECEPTION')],
        person('Paulo', 'OWNER'),
      ]),
    );
    expect(view.step).toBe(7);
    expect(await t.mails()).toHaveLength(3);
    expect(view.seats.others).toEqual(['Carla']);
  });

  it('com um errado, nenhum sai, e cada linha diz o seu erro', async () => {
    await invite([person('Carla')]);
    const before = await t.mails();
    expect(
      fields(
        await invite([
          person('Beatriz'),
          person('Carla'),
          { ...person('Outra'), email: 'beatriz@exemplo.com' },
        ]),
      ),
    ).toEqual({
      'people.1.email': ['Esse e-mail já está na equipe.'],
      'people.2.email': ['Este e-mail já está na lista.'],
    });
    expect(await t.mails()).toEqual(before);
    expect(t.prisma.clinicInvite.rows).toHaveLength(1);
  });

  it('uma falha nossa ao conferir a lista não vira erro de uma linha', async () => {
    jest
      .spyOn(t.app.get(TeamService), 'assertNotInTeam')
      .mockRejectedValueOnce(new Error('caiu'));
    expect(outcome(await invite([person('Carla')]))).toBe('500 INTERNAL_ERROR');
    expect(await t.mails()).toEqual([]);
  });

  it('sem vaga para todos, recusa', async () => {
    plan.seats = 1;
    expect(outcome(await invite([person('Carla'), person('Bia')]))).toBe(
      '409 NO_FREE_SEAT',
    );
    expect(row().onboardingStep).toBe(1);
  });

  it('dá para pular', async () => {
    expect(saved(await ana.post('/onboarding/skip-invites', {})).step).toBe(7);
  });
});

describe('conclusão', () => {
  it('só no último passo, e depois nada mais muda por aqui', async () => {
    const finish = () => ana.post('/onboarding/complete', {});
    expect(outcome(await finish())).toBe('409 CONFLICT');
    await ana.post('/onboarding/skip-invites', {});
    expect(saved(await finish()).isCompleted).toBe(true);
    expect(outcome(await finish())).toBe('200');
    const { body } = await ana.get('/auth/session');
    expect(
      (body as unknown as SessionView).clinics[0].onboardingStep,
    ).toBeNull();
    const answers = [
      await put('type', { type: 'BODY' }),
      await put('clinic', { name: 'Outra' }),
      ...[
        await put('hours', { week: [] }),
        await put('attending', attending()),
      ],
      ...[await put('services', { services: [] }), await invite([person('X')])],
      await ana.post('/onboarding/skip-invites', {}),
    ];
    expect(new Set(answers.map(outcome))).toEqual(new Set(['409 CONFLICT']));
  });
});

describe('sugestões', () => {
  it('cada tipo tem as suas, dentro dos limites de um serviço', () => {
    const all = Object.values(SUGGESTIONS);
    expect(all.map((list) => list.length)).toEqual([5, 8, 3, 4, 4, 4, 1]);
    for (const list of all) {
      expect(new Set(list.map(({ name }) => name)).size).toBe(list.length);
      for (const { key, durationMinutes } of list) {
        const { category, color } = detailsOf(key);
        expect(durationMinutes % 5).toBe(0);
        expect(category).toBeGreaterThan(0);
        expect(category).toBeLessThan(6);
        expect(SERVICE_COLORS).toContain(color);
      }
    }
    expect(detailsOf('outra')).toEqual(detailsOf(null));
  });
});
