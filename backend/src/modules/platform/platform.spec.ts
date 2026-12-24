import { Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  advance,
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { type Answer, Browser, outcome } from '../../test/auth/browser';
import { totpCodeAt } from '../auth/two-factor/totp';
import { PriceChangesService } from '../prices/price-changes.service';
import { changedFields, totalsOf } from './documents/documents.service';

/** O que o banco responde quando duas pessoas gravam a mesma chave juntas. */
const duplicate = () =>
  Promise.reject(
    new Prisma.PrismaClientKnownRequestError('repetido', {
      ...{ code: 'P2002', clientVersion: '7' },
    }),
  );
const lost = () => Promise.resolve({ count: 0 });
const at = (iso: string) => new Date(iso);
const TRIAL_END = at('2026-12-25T02:59:59.999Z');

let t: AuthApp;
let ips = 0;
let bruno: Browser;
let clinic: { id: string; name: string };
let plan: Record<string, unknown>;
let ana: { id: string; email: string };
let member: Record<string, unknown>;

const enter = async (role: 'SUPER_ADMIN' | 'ATTENDANT') => {
  const { email } = t.person({ platformRole: role });
  ips += 1;
  const browser = new Browser(t.app, `198.51.100.${ips}`);
  await browser.login(email, PASSWORD);
  const { body } = await browser.post('/auth/two-factor/setup', {});
  await browser.post('/auth/two-factor/enable', {
    code: totpCodeAt(body.secret as string, Date.now()),
  });
  return browser;
};
const prices = (number: number, extra: object = {}) =>
  t.prisma.priceTable.put({
    ...{ number, baseMonthlyCents: 7990, seatMonthlyCents: 2290 },
    ...{ semiannualDiscountPct: 10, annualDiscountPct: 25 },
    ...{ validFrom: at('2026-12-15T03:00:00Z'), existingClinicsFrom: null },
    ...{ canceledAt: null, createdById: null, canceledById: null },
    ...extra,
  });
const act = (path: string, body?: object) =>
  bruno.post(`/platform/clinics/${clinic.id}/${path}`, body);
const documents = () =>
  ['TERMS_OF_USE', 'PRIVACY_POLICY', 'DATA_PROCESSING_AGREEMENT'].map((kind) =>
    t.prisma.legalDocumentVersion.put({
      ...{ kind, version: 1, body: 'Um', changeSummary: 'x' },
      ...{ changeItems: [], isProvisional: true },
      effectiveAt: at('2026-12-01T03:00:00Z'),
    }),
  );
const tokenFor = async (email: string) => {
  await t.settle();
  const mail = t.sent.filter(({ to }) => to === email).at(-1);
  return /#token=(\S+)/.exec(mail?.text ?? '')?.[1] ?? '';
};
const message = ({ body }: Answer) => body.error?.message;

beforeEach(async () => {
  freezeClock();
  jest.spyOn(Logger.prototype, 'error').mockImplementation();
  ips = 0;
  t = await createAuthApp();
  clinic = t.clinic('Clínica Modelo');
  const { id } = prices(1);
  plan = t.prisma.subscription.put({
    ...{ clinicId: clinic.id, status: 'TRIAL', cycle: 'MONTHLY', seats: 3 },
    ...{ priceTableId: id, trialEndsAt: TRIAL_END, pastDueSince: null },
    ...{ readOnlySince: null, currentPeriodEnd: null },
  });
  ana = t.person({ email: 'ana@exemplo.com' });
  member = t.join(ana.id, clinic.id);
  bruno = await enter('SUPER_ADMIN');
  await t.settle();
  t.sent.length = 0;
  t.prisma.notification.rows.length = 0;
}, 20_000);
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('a lista e a página', () => {
  it('filtra, busca e limita, sem mudar as contagens', async () => {
    const read = async (query: string) => {
      const { body } = await bruno.get(`/platform/clinics?${query}`);
      return [(body.items as unknown[]).length, body.total, body.counts];
    };
    const counts = expect.objectContaining({ ALL: 1, TRIAL: 1 }) as unknown;
    expect(await read('')).toEqual([1, 1, counts]);
    expect(await read('situation=ACTIVE')).toEqual([0, 0, counts]);
    expect(await read('cycle=ANNUAL')).toEqual([0, 0, counts]);
    expect(await read('search=modelo&sort=name&dir=desc&limit=1')).toEqual([
      ...[1, 1, counts],
    ]);
    for (const query of ['sort=x', 'limit=0', 'situation=X', 'dir=up']) {
      expect(outcome(await bruno.get(`/platform/clinics?${query}`))).toBe(
        '400 VALIDATION_ERROR',
      );
    }
  });

  it('a clínica de demonstração, sem assinatura, fica fora', async () => {
    const demo = t.clinic('Demonstração');
    expect((await bruno.get('/platform/clinics')).body.total).toBe(1);
    const path = `/platform/clinics/${demo.id}`;
    expect(outcome(await bruno.get(path))).toBe('404 NOT_FOUND');
    expect(outcome(await bruno.post(`${path}/unblock`, {}))).toBe(
      '404 NOT_FOUND',
    );
  });

  it('os convites da equipe aparecem, e só o que vale segura vaga', async () => {
    for (const [name, expiresAt] of [
      ['Bia', '2026-12-29T12:00:00Z'],
      ['Caio', '2026-12-01T12:00:00Z'],
    ]) {
      t.prisma.clinicInvite.put({
        ...{ name, email: `${name}@exemplo.com`, clinicId: clinic.id },
        ...{ role: 'PROFESSIONAL', alsoAttends: false },
        ...{ expiresAt: at(expiresAt), lastSentAt: at(expiresAt) },
      });
    }
    const { body } = await bruno.get(`/platform/clinics/${clinic.id}`);
    expect(body).toMatchObject({
      invites: [
        { name: 'Bia', takesSeat: true, isExpired: false },
        { name: 'Caio', takesSeat: false, isExpired: true },
      ],
      seatHolders: [{ name: 'Bia', kind: 'invite' }],
    });
  });

  it('no histórico da troca de preço, o atendente não vê valores', async () => {
    prices(2, {
      ...{ baseMonthlyCents: 8990 },
      existingClinicsFrom: at('2027-02-01T03:00:00Z'),
    });
    const changes = t.app.get(PriceChangesService);
    await changes.schedule();
    await changes.apply(at('2027-02-02T03:00:00Z'));
    const julia = await enter('ATTENDANT');
    const read = async (from: Browser) => {
      const { body } = await from.get(`/platform/clinics/${clinic.id}`);
      return (body.history as { action: string; details: object }[]).find(
        ({ action }) => action === 'clinic.price_changed',
      )?.details;
    };
    expect(await read(bruno)).toEqual({
      ...{ from: 1, to: 2, fromCents: 12570, toCents: 13570 },
    });
    expect(await read(julia)).toEqual({ from: 1, to: 2 });
  });

  it('o atendente vê a página sem nenhum valor', async () => {
    prices(2, { existingClinicsFrom: at('2027-02-01T03:00:00Z') });
    await t.app.get(PriceChangesService).schedule();
    const julia = await enter('ATTENDANT');
    const path = `/platform/clinics/${clinic.id}`;
    expect((await bruno.get(path)).body.priceChange).toMatchObject({
      tableNumber: 2,
    });
    expect((await julia.get(path)).body).toMatchObject({
      ...{ priceChange: null, baseCents: null, seatCents: null },
    });
  });
});

describe('as ações', () => {
  it('a cancelada não muda de vagas, e a quantidade velha é recusada', async () => {
    const body = { seats: 5, currentSeats: 2, reason: 'x' };
    expect(message(await act('seats', body))).toMatch(/^A quantidade de vagas/);
    plan.status = 'CANCELED';
    expect(message(await act('seats', body))).toBe(
      'As vagas de uma clínica cancelada não mudam.',
    );
  });

  it('só estende o teste de quem está em teste ou travou no fim dele', async () => {
    const body = { days: 3, reason: 'x' };
    for (const change of [
      { status: 'ACTIVE' },
      { status: 'READ_ONLY', pastDueSince: at('2026-12-01T03:00:00Z') },
      { status: 'TRIAL', pastDueSince: null, trialEndsAt: null },
    ]) {
      Object.assign(plan, change);
      expect(outcome(await act('extend-trial', body))).toBe('409 CONFLICT');
    }
    plan.trialEndsAt = at('2026-12-20T02:59:59.999Z');
    // Já acabou: conta de hoje.
    expect((await act('extend-trial', body)).body.trialEndsAt).toBe(
      '2026-12-26T02:59:59.999Z',
    );
    expect(outcome(await act('extend-trial', { ...body, days: 5 }))).toBe(
      '400 VALIDATION_ERROR',
    );
  });

  it('bloqueia e desbloqueia, com o motivo só na auditoria da plataforma', async () => {
    const body = { reason: 'Uso indevido', password: PASSWORD };
    for (const [kind, text] of [
      ['FRAUD', 'Motivo: Fraude. Uso indevido. Enquanto'],
      ['ABUSE', 'Motivo: Abuso. Uso indevido. Enquanto'],
      ['COURT_ORDER', 'Motivo: Ordem judicial. Uso indevido. Enquanto'],
    ]) {
      const res = await act('block', { ...body, kind });
      expect(res.body.can).toMatchObject({ block: false, unblock: true });
      await t.settle();
      expect(t.sent.at(-1)?.text).toContain(text);
      await act('unblock', { note: 'Resolvido' });
    }
    expect(outcome(await act('block', { ...body, kind: 'ABUSE' }))).toBe('200');
    expect(outcome(await act('block', { ...body, kind: 'ABUSE' }))).toBe(
      '409 CONFLICT',
    );
    expect(JSON.stringify(t.prisma.auditLog.rows)).not.toContain('indevido');
    expect(JSON.stringify(t.prisma.platformAuditLog.rows)).toContain(
      'Uso indevido',
    );
  });

  it('estende até uma data de no máximo 90 dias', async () => {
    const until = (day: string) =>
      act('extend-trial', { until: day, reason: 'x' });
    for (const day of ['2026-12-24', '2027-03-23', '2026-02-31']) {
      expect(message(await until(day))).toMatch(/até 22\/03\/2027\.$/);
    }
    expect((await until('2027-03-22')).body.trialEndsAt).toBe(
      '2027-03-23T02:59:59.999Z',
    );
    await t.settle();
    expect(t.sent.at(-1)?.text).toContain('agora vai até 22/03, às 23:59.');
  });

  it('muda as vagas, avisa quem é titular e respeita as que estão em uso', async () => {
    Object.assign(member, { alsoAttends: true });
    t.join(t.person().id, clinic.id, 'PROFESSIONAL');
    const seats = (n: number, currentSeats: number) =>
      act('seats', { seats: n, currentSeats, reason: 'Pediu' });
    expect((await seats(4, 3)).body).toMatchObject({
      ...{ seats: 4, usedSeats: 2, seatHolders: [{ kind: 'member' }, {}] },
      lastSeatChange: { from: 3, to: 4, byPlatform: true },
    });
    expect(outcome(await seats(4, 3))).toBe('200');
    await t.settle();
    expect(t.sent).toHaveLength(1);
    expect(message(await seats(1, 4))).toMatch(/^2 vagas estão em uso/);
  });

  it('desliga o 2FA, e a pessoa é avisada', async () => {
    const path = `members/${String(member.id)}/two-factor/disable`;
    const body = { identity: 'OTHER', reason: 'x', password: PASSWORD };
    expect(outcome(await act(path, body))).toBe('409 TWO_FACTOR_NOT_ENABLED');
    t.prisma.userTwoFactor.put({ userId: ana.id, enabledAt: new Date() });
    expect((await act(path, body)).body.members).toMatchObject([
      { twoFactorEnabled: false },
    ]);
    expect(await t.mails()).toHaveLength(1);
  });

  it('a troca de e-mail pelo suporte: o link confirma uma vez só', async () => {
    const other = t.join(ana.id, t.clinic('Outra').id);
    const path = `members/${String(member.id)}/email`;
    const body = { identity: 'OTHER', reason: 'x', password: PASSWORD };
    t.join(t.person({ email: 'fe@exemplo.com' }).id, clinic.id, 'RECEPTION');
    expect(
      message(await act(path, { ...body, newEmail: 'fe@exemplo.com' })),
    ).toBe('Esse e-mail já é de outra pessoa da clínica.');
    expect(
      (await act(path, { ...body, newEmail: 'nova@exemplo.com' })).body.members,
    ).toMatchObject([{ pendingEmail: 'nova@exemplo.com' }, {}]);
    const token = await tokenFor('nova@exemplo.com');
    const guest = new Browser(t.app, '198.51.100.90');
    const url = '/auth/email-confirm';
    expect((await guest.post(`${url}/preview`, { token })).body).toEqual({
      newEmail: 'nova@exemplo.com',
    });
    expect(outcome(await guest.post(url, { token }))).toBe('204');
    expect(outcome(await guest.post(url, { token }))).toBe(
      '400 EMAIL_LINK_INVALID',
    );
    expect(outcome(await guest.login('nova@exemplo.com', PASSWORD))).toBe(
      '200',
    );
    expect(
      t.prisma.auditLog.rows.filter(
        ({ clinicId }) => clinicId === other.clinicId,
      ),
    ).toHaveLength(2);
    const { history } = (await bruno.get(`/platform/clinics/${clinic.id}`))
      .body;
    expect(history).toMatchObject([{}, {}, { action: 'clinic.created' }]);
  });

  it('"Não fui eu" cancela a troca do suporte e avisa quem pediu', async () => {
    await act(`members/${String(member.id)}/email`, {
      ...{ identity: 'OTHER', reason: 'x', password: PASSWORD },
      newEmail: 'nova@exemplo.com',
    });
    const token = await tokenFor(ana.email);
    const guest = new Browser(t.app, '198.51.100.91');
    const url = '/auth/password/not-me';
    expect((await guest.post(`${url}/preview`, { token })).body).toMatchObject({
      requestedBy: { name: 'A equipe da DaskClinic', clinicName: null },
    });
    await guest.post(url, { token });
    await t.settle();
    expect(t.prisma.notification.rows.at(-1)).toMatchObject({
      ...{ clinicId: null, link: `/plataforma/clinicas/${clinic.id}` },
    });
    expect(
      outcome(
        await guest.post('/auth/email-confirm', {
          token: await tokenFor('nova@exemplo.com'),
        }),
      ),
    ).toBe('400 EMAIL_LINK_INVALID');
  });

  it('dois pedidos no mesmo instante: o segundo não grava', async () => {
    t.prisma.subscription.updateMany = () => Promise.resolve({ count: 0 });
    expect(
      message(await act('extend-trial', { days: 3, reason: 'x' })),
    ).toMatch(/^A clínica mudou/);
    expect(outcome(await act('unblock', {}))).toBe('409 CONFLICT');
  });

  it('texto que não é texto, e o ponto final de quem escreveu', async () => {
    const body = { kind: 'ABUSE', password: PASSWORD };
    expect(outcome(await act('block', { ...body, reason: 7 }))).toBe(
      '400 VALIDATION_ERROR',
    );
    await act('block', { ...body, reason: 'Uso indevido!' });
    await t.settle();
    expect(t.sent[0].text).toContain('Abuso. Uso indevido! Enquanto');
  });

  it('3 links por hora para a mesma pessoa', async () => {
    const path = `members/${String(member.id)}/email`;
    const ask = async () => {
      advance(61_000);
      return act(path, {
        ...{ identity: 'OTHER', reason: 'x', password: PASSWORD },
        newEmail: 'nova@exemplo.com',
      });
    };
    for (let i = 0; i < 3; i += 1) expect(outcome(await ask())).toBe('200');
    expect(message(await ask())).toMatch(/^Este e-mail já recebeu 3 links/);
  });

  it('dois cliques juntos no "Não fui eu", e quem pediu já sem conta', async () => {
    const ask = () => {
      advance(61_000);
      return act(`members/${String(member.id)}/email`, {
        ...{ identity: 'OTHER', reason: 'x', password: PASSWORD },
        newEmail: 'nova@exemplo.com',
      });
    };
    await ask();
    const guest = new Browser(t.app, '198.51.100.96');
    const url = '/auth/password/not-me';
    const { updateMany } = t.prisma.emailChangeRequest;
    t.prisma.emailChangeRequest.updateMany = lost;
    const refused = await guest.post(url, { token: await tokenFor(ana.email) });
    expect(refused.status).toBe(400);
    t.prisma.emailChangeRequest.updateMany = updateMany;
    await ask();
    const last = t.prisma.emailChangeRequest.rows.at(-1) ?? {};
    last.requestedById = null;
    t.prisma.notification.rows.length = 0;
    await guest.post(url, { token: await tokenFor(ana.email) });
    await t.settle();
    expect(last.canceledAt).toBeInstanceOf(Date);
    expect(t.prisma.notification.rows).toEqual([]);
  });

  it('dois cliques juntos no link: o segundo lê que ele não vale mais', async () => {
    await act(`members/${String(member.id)}/email`, {
      ...{ identity: 'OTHER', reason: 'x', password: PASSWORD },
      newEmail: 'nova@exemplo.com',
    });
    const token = await tokenFor('nova@exemplo.com');
    t.prisma.emailChangeRequest.updateMany = lost;
    const guest = new Browser(t.app, '198.51.100.94');
    expect(outcome(await guest.post('/auth/email-confirm', { token }))).toBe(
      '400 EMAIL_LINK_INVALID',
    );
  });

  it('sem titular, o bloqueio não manda e-mail', async () => {
    member.isHolder = false;
    const body = { kind: 'FRAUD', reason: 'x', password: PASSWORD };
    expect(outcome(await act('block', body))).toBe('200');
    expect(outcome(await act('unblock', {}))).toBe('200');
    expect(await t.mails()).toEqual([]);
  });

  it('o e-mail igual, o de outra conta e a pessoa que saiu', async () => {
    t.person({ email: 'outra@exemplo.com' });
    const path = `members/${String(member.id)}/email`;
    const body = { identity: 'OTHER', reason: 'x', password: PASSWORD };
    const change = (newEmail: string) => act(path, { ...body, newEmail });
    expect(outcome(await change('Ana@exemplo.com'))).toBe(
      '400 EMAIL_UNCHANGED',
    );
    expect(message(await change('outra@exemplo.com'))).toBe(
      'Esse e-mail já é de outra conta.',
    );
    expect(outcome(await change('nova@exemplo.com'))).toBe('200');
    expect(outcome(await change('nova@exemplo.com'))).toBe('429 RATE_LIMITED');
    member.isActive = false;
    expect(message(await change('nova@exemplo.com'))).toBe(
      'Esta pessoa não está mais ativa na clínica.',
    );
  });
});

describe('a clínica nova', () => {
  const NEW = {
    ...{ name: 'Espaço Vitta', type: 'BODY', holderName: 'Simone Barros' },
    ...{ holderEmail: 'simone@exemplo.com', seats: 1, cycle: 'MONTHLY' },
  };
  const create = (extra: object = {}) =>
    bruno.post('/platform/clinics', { ...NEW, ...extra });

  it('a conta da equipe não serve, e quem já tem conta lê outro texto', async () => {
    t.person({ email: 'suporte@exemplo.com', platformRole: 'ATTENDANT' });
    expect(
      message(await create({ holderEmail: 'suporte@exemplo.com' })),
    ).toMatch(/^A conta da equipe/);
    expect(outcome(await create({ holderEmail: ana.email }))).toBe('200');
    expect(outcome(await create())).toBe('200');
    await t.settle();
    const [first, second] = t.sent.map(({ text }) => text);
    expect(first).toContain('Entre com a sua conta para começar');
    expect(second).toContain('Crie a sua conta para começar');
    expect(second).toContain('O convite vale até 29/12/2026.');
  });

  it('quem aceita vira titular, e o teste começa', async () => {
    const versions = documents();
    const { body } = await create();
    const { id } = body.clinic as { id: string };
    const token = await tokenFor(NEW.holderEmail);
    const guest = new Browser(t.app, '198.51.100.92');
    expect(
      (await guest.post('/auth/invite/preview', { token })).body,
    ).toMatchObject({
      ...{ becomesHolder: true, inviterName: 'A equipe da DaskClinic' },
    });
    const accepted = await guest.post('/auth/invite/accept', {
      ...{ token, name: 'Simone Barros', password: PASSWORD },
      acceptedVersionIds: versions.map((item) => item.id),
    });
    expect(outcome(accepted)).toBe('200');
    await t.settle();
    expect((await bruno.get(`/platform/clinics/${id}`)).body).toMatchObject({
      ...{ holder: { name: 'Simone Barros' }, holderInvite: null },
      trialEndsAt: '2026-12-30T02:59:59.999Z',
      history: [{ action: 'clinic.trial_started' }, {}],
    });
    expect(t.prisma.notification.rows.at(-1)).toMatchObject({
      title: 'Nova clínica cadastrada',
      body: 'Espaço Vitta · em teste até 29/12.',
    });
  });

  it('a recusa e o pedido de outro convite vão para o sino da plataforma', async () => {
    const { body } = await create();
    const { id } = body.clinic as { id: string };
    const guest = new Browser(t.app, '198.51.100.93');
    const token = await tokenFor(NEW.holderEmail);
    await guest.post('/auth/invite/decline', { token });
    await t.settle();
    const path = `/platform/clinics/${id}/holder-invite`;
    advance(61_000);
    expect(outcome(await bruno.post(`${path}/resend`))).toBe('200');
    expect(outcome(await bruno.post(`${path}/resend`))).toBe(
      '429 RATE_LIMITED',
    );
    const second = await tokenFor(NEW.holderEmail);
    expect(second).not.toBe(token);
    const [invite] = t.prisma.clinicInvite.rows;
    invite.expiresAt = at('2026-12-22T11:00:00Z');
    await guest.post('/auth/invite/request-new', { token: second });
    await t.settle();
    expect(
      t.prisma.notification.rows.map(({ title, body: text }) => [title, text]),
    ).toEqual([
      ['Convite recusado', 'Simone Barros recusou o convite de Espaço Vitta.'],
      [
        'Pedido de convite novo',
        'O convite de Simone Barros para Espaço Vitta venceu, e a pessoa pediu outro.',
      ],
    ]);
    const fixed = await bruno.patch(path, {
      ...{ name: 'Simone B.', email: 'outra@exemplo.com', password: PASSWORD },
    });
    expect(fixed.body.clinic).toMatchObject({
      holderInvite: { name: 'Simone B.', email: 'outra@exemplo.com' },
    });
  });

  it('corrigir só o nome não manda outro convite', async () => {
    const { body } = await create();
    const { id } = body.clinic as { id: string };
    const path = `/platform/clinics/${id}/holder-invite`;
    const change = (name: string) =>
      bruno.patch(path, { name, email: NEW.holderEmail, password: PASSWORD });
    expect((await change(NEW.holderName)).body.inviteLink).toBeNull();
    expect((await change('Simone B.')).body).toMatchObject({
      ...{ inviteLink: null, clinic: { holderInvite: { name: 'Simone B.' } } },
    });
    expect(await t.mails()).toHaveLength(1);
    t.prisma.clinicInvite.updateMany = () => Promise.resolve({ count: 0 });
    expect(outcome(await change('Outra'))).toContain('INVITE');
  });

  it('o endereço que outra clínica pegou antes é trocado, até 5 vezes', async () => {
    const save = t.prisma.clinic.create;
    let calls = 0;
    t.prisma.clinic.create = (args) => {
      calls += 1;
      return calls === 1 ? duplicate() : save(args);
    };
    expect(outcome(await create())).toBe('200');
    expect(calls).toBe(2);
    t.prisma.clinic.create = duplicate;
    expect(outcome(await create({ holderEmail: 'b@exemplo.com' }))).not.toBe(
      '200',
    );
  });

  it('3 convites por hora, e o aceito no meio não é reenviado', async () => {
    const { body } = await create();
    const { id } = body.clinic as { id: string };
    const resend = () => {
      advance(61_000);
      return bruno.post(`/platform/clinics/${id}/holder-invite/resend`);
    };
    const { updateMany } = t.prisma.clinicInvite;
    t.prisma.clinicInvite.updateMany = lost;
    expect(outcome(await resend())).toContain('INVITE');
    t.prisma.clinicInvite.updateMany = updateMany;
    expect(outcome(await resend())).toBe('200');
    expect(outcome(await resend())).toBe('200');
    expect(message(await resend())).toMatch(/^Este e-mail já recebeu 3/);
  });

  it('nasce com um preço já marcado: recebe o aviso na hora', async () => {
    prices(2, {
      ...{ baseMonthlyCents: 8990, validFrom: at('2027-01-10T03:00:00Z') },
      existingClinicsFrom: at('2026-12-28T03:00:00Z'),
    });
    await create({ name: 'Clínica Flora' });
    const token = await tokenFor(NEW.holderEmail);
    const versions = documents();
    await new Browser(t.app, '198.51.100.95').post('/auth/invite/accept', {
      ...{ token, name: 'Simone', password: PASSWORD },
      acceptedVersionIds: versions.map((item) => item.id),
    });
    await t.settle();
    expect(t.sent.at(-1)?.text).toContain(
      'O plano da Clínica Flora, com 1 vaga, passa de R$ 79,90 para R$ 89,90 por mês.',
    );
    // 30 dias depois do aviso, e não na data das outras.
    expect(t.sent.at(-1)?.subject).toBe('O preço vai mudar em 21/01/2027');
  });

  it('sem convite de titular, não há o que reenviar', async () => {
    expect(outcome(await act('holder-invite/resend'))).toContain('INVITE');
  });
});

describe('os preços', () => {
  const NEW = {
    ...{ baseMonthlyCents: 8990, seatMonthlyCents: 2290 },
    ...{ semiannualDiscountPct: 10, annualDiscountPct: 25 },
    ...{ newClinicsFrom: '2026-12-22', existingClinicsFrom: '2027-01-21' },
  };
  const change = () => t.prisma.priceChange.rows[0];
  const changes = () => t.app.get(PriceChangesService);

  it('vale hoje para as novas: não dá mais para cancelar', async () => {
    const { body } = await bruno.post('/platform/prices', NEW);
    expect(body).toMatchObject({
      ...{ current: { number: 2 }, change: { canCancel: false } },
      ...{ today: '2026-12-22', earliestExistingFrom: '2027-01-21' },
    });
    const { id } = (body.current ?? {}) as { id: string };
    const cancel = (which: string) =>
      bruno.post(`/platform/prices/${which}/cancel`, { password: PASSWORD });
    expect(outcome(await cancel(id))).toBe('409 CONFLICT');
    expect(outcome(await cancel(clinic.id))).toBe('404 NOT_FOUND');
  });

  it('marca, avisa e cancela: quem foi avisado fica sabendo', async () => {
    const future = { ...NEW, newClinicsFrom: '2026-12-23' };
    for (const wrong of [
      { newClinicsFrom: '2026-12-21' },
      { existingClinicsFrom: '2027-01-20' },
    ]) {
      expect(
        message(await bruno.post('/platform/prices', { ...future, ...wrong })),
      ).toMatch(/escolha uma data a partir de/);
    }
    const { body } = await bruno.post('/platform/prices', future);
    expect(body).toMatchObject({ canPrepare: false });
    expect(outcome(await bruno.post('/platform/prices', future))).toBe(
      '409 CONFLICT',
    );
    await t.settle();
    const { table } = body.change as { table: { id: string } };
    const cancel = () =>
      bruno.post(`/platform/prices/${table.id}/cancel`, { password: PASSWORD });
    expect((await cancel()).body).toMatchObject({
      ...{ change: null, history: [{ status: 'CANCELED' }, {}] },
    });
    expect(outcome(await cancel())).toBe('409 CONFLICT');
    await t.settle();
    expect(t.sent.map(({ subject }) => subject)).toEqual([
      'O preço vai mudar em 21/01/2027',
      'O preço não vai mais mudar',
    ]);
  });

  it('quem não muda de valor não recebe aviso', async () => {
    await bruno.post('/platform/prices', {
      ...{ ...NEW, baseMonthlyCents: 7990, annualDiscountPct: 30 },
    });
    expect(await t.mails()).toEqual([]);
    expect(change().notifiedAt).toBeInstanceOf(Date);
  });

  it('o aviso que falhou sai na próxima passada', async () => {
    const { createMany } = t.prisma.notification;
    t.prisma.notification.createMany = () => Promise.reject(new Error('banco'));
    await bruno.post('/platform/prices', NEW);
    await t.settle();
    expect(change().notifiedAt).toBeNull();
    t.prisma.notification.createMany = createMany;
    expect(await changes().notify()).toBe(1);
    expect(await changes().notify()).toBe(0);
  });

  it('o ano pago vai até o fim com o preço dele, e a cancelada não troca', async () => {
    await bruno.post('/platform/prices', NEW);
    await t.settle();
    const later = at('2027-02-01T12:00:00Z');
    plan.cycle = 'ANNUAL';
    plan.currentPeriodEnd = at('2027-06-01T03:00:00Z');
    expect(await changes().apply(later)).toBe(0);
    plan.status = 'CANCELED';
    plan.cycle = 'MONTHLY';
    expect(await changes().apply(later)).toBe(0);
    plan.status = 'ACTIVE';
    expect(await changes().apply(later)).toBe(1);
    expect(plan.priceTableId).toBe(t.prisma.priceTable.rows[1].id);
    expect(await changes().apply(later)).toBe(0);
  });

  it('duas pessoas salvam ou cancelam juntas: a segunda confere', async () => {
    const { create } = t.prisma.priceTable;
    t.prisma.priceTable.create = duplicate;
    expect(message(await bruno.post('/platform/prices', NEW))).toMatch(
      /^Outra tabela de preços foi criada/,
    );
    t.prisma.priceTable.create = create;
    const future = { ...NEW, newClinicsFrom: '2026-12-23' };
    const { body } = await bruno.post('/platform/prices', future);
    const { table } = body.change as { table: { id: string } };
    t.prisma.priceTable.updateMany = lost;
    expect(
      outcome(
        await bruno.post(`/platform/prices/${table.id}/cancel`, {
          password: PASSWORD,
        }),
      ),
    ).toBe('409 CONFLICT');
  });

  it('uma falha sem mensagem também fica para depois', async () => {
    t.prisma.notification.createMany = jest.fn().mockRejectedValue('caiu');
    await bruno.post('/platform/prices', NEW);
    await t.settle();
    expect(change().notifiedAt).toBeNull();
  });

  it('duas passadas juntas não avisam nem trocam em dobro', async () => {
    await bruno.post('/platform/prices', NEW);
    await t.settle();
    change().notifiedAt = null;
    t.prisma.priceChange.updateMany = lost;
    expect(await changes().notify()).toBe(0);
    expect(await changes().apply(at('2027-02-01T12:00:00Z'))).toBe(0);
    expect(t.sent).toHaveLength(1);
  });

  it('duas mudanças em sequência: cada aviso parte do valor daquele dia', async () => {
    await bruno.post('/platform/prices', NEW);
    await t.settle();
    advance(2 * 24 * 60 * 60_000);
    bruno = await enter('SUPER_ADMIN');
    const { body } = await bruno.post('/platform/prices', {
      ...{ ...NEW, baseMonthlyCents: 9990 },
      ...{ newClinicsFrom: '2026-12-26', existingClinicsFrom: '2027-03-01' },
    });
    await t.settle();
    const texts = () =>
      t.sent
        .filter(({ to }) => to === ana.email)
        .map(({ text }) => /passa de .* por mês/.exec(text)?.[0]);
    expect(texts()).toEqual([
      'passa de R$ 125,70 para R$ 135,70 por mês',
      'passa de R$ 135,70 para R$ 145,70 por mês',
    ]);
    // Cancelada a segunda, a primeira ainda vai acontecer.
    const { table } = body.change as { table: { id: string } };
    await bruno.post(`/platform/prices/${table.id}/cancel`, {
      password: PASSWORD,
    });
    await t.settle();
    expect(t.sent.at(-1)?.subject).toBe('O preço vai mudar em 21/01/2027');
  });

  it('cancelada a que não mudava o valor, ninguém é avisado', async () => {
    const { body } = await bruno.post('/platform/prices', {
      ...{ ...NEW, baseMonthlyCents: 7990, annualDiscountPct: 30 },
      newClinicsFrom: '2026-12-23',
    });
    await t.settle();
    const { table } = body.change as { table: { id: string } };
    await bruno.post(`/platform/prices/${table.id}/cancel`, {
      password: PASSWORD,
    });
    expect(await t.mails()).toEqual([]);
  });

  it('uma tabela mais nova que já valeu dispensa a mudança antiga', async () => {
    await bruno.post('/platform/prices', NEW);
    await t.settle();
    plan.priceTableId = prices(3).id;
    expect(await changes().apply(at('2027-02-01T12:00:00Z'))).toBe(0);
    expect(change().canceledAt).toBeInstanceOf(Date);
  });
});

describe('os documentos', () => {
  const VERSION = {
    ...{ changeSummary: 'Mudou.', body: 'Texto', isProvisional: false },
    changeItems: [{ title: 'Prazo', text: '30 dias' }],
    effectiveOn: '2026-12-23',
  };

  it('a primeira versão, e salvar sem mudar nada não grava', async () => {
    const path = '/platform/documents/LINK_PRIVACY_POLICY/versions';
    const { body } = await bruno.post(path, VERSION);
    const kinds = body as unknown as {
      totals: unknown;
      versions: { id: string }[];
    }[];
    expect(kinds[3]).toMatchObject({
      ...{ totals: null, versions: [{ version: 1, status: 'SCHEDULED' }] },
    });
    const one = `/platform/documents/versions/${kinds[3].versions[0].id}`;
    const logs = () => t.prisma.platformAuditLog.rows.length;
    const before = logs();
    expect(outcome(await bruno.patch(one, VERSION))).toBe('200');
    expect(logs()).toBe(before);
    t.prisma.legalDocumentVersion.updateMany = () =>
      Promise.resolve({ count: 0 });
    expect(outcome(await bruno.patch(one, { ...VERSION, body: 'Outro' }))).toBe(
      '409 CONFLICT',
    );
    expect((await bruno.get(one)).body.previousBody).toBeNull();
    const missing = `/platform/documents/versions/${clinic.id}`;
    expect(outcome(await bruno.get(missing))).toBe('404 NOT_FOUND');
    expect(outcome(await bruno.patch(missing, VERSION))).toBe('404 NOT_FOUND');
  });

  it('mostra quem aceitou, e o contrato só pede a quem é titular', async () => {
    const [terms, , contract] = documents();
    t.join(t.person({ email: 'fe@exemplo.com' }).id, clinic.id, 'RECEPTION');
    for (const { id: versionId } of [terms, contract]) {
      t.prisma.legalAcceptance.put({
        ...{ versionId, userId: ana.id, clinicId: clinic.id },
        acceptedAt: at('2026-12-02T03:00:00Z'),
      });
    }
    const read = async (kind: string) =>
      (await bruno.get(`/platform/documents/${kind}/acceptances`)).body.clinics;
    expect(await read('TERMS_OF_USE')).toMatchObject([
      { holderName: 'Ana Lima', accepted: 1, total: 2 },
    ]);
    expect(await read('DATA_PROCESSING_AGREEMENT')).toMatchObject([
      { accepted: 1, total: 1 },
    ]);
    const page = await bruno.get(`/platform/clinics/${clinic.id}`);
    expect(page.body.legal).toMatchObject([
      { kind: 'TERMS_OF_USE', people: [{}, { acceptedAt: null }] },
      { kind: 'PRIVACY_POLICY', people: [{ acceptedAt: null }, {}] },
      { kind: 'DATA_PROCESSING_AGREEMENT', people: [{ isHolder: true }] },
    ]);
    const path = '/platform/documents/TERMS_OF_USE/versions';
    for (const effectiveOn of ['2026-12-22', '2026-02-31']) {
      expect(outcome(await bruno.post(path, { ...VERSION, effectiveOn }))).toBe(
        '400 VALIDATION_ERROR',
      );
    }
    const { body } = await bruno.post(path, VERSION);
    const [{ versions }] = body as unknown as { versions: { id: string }[] }[];
    expect(outcome(await bruno.post(path, VERSION))).toBe('409 CONFLICT');
    const one = (id: unknown) => `/platform/documents/versions/${String(id)}`;
    const edit = { ...VERSION, body: 'Três' };
    expect(outcome(await bruno.patch(one(versions[0].id), edit))).toBe('200');
    expect((await bruno.get(one(versions[0].id))).body).toMatchObject({
      ...{ body: 'Três', previousBody: 'Um', version: 2 },
    });
    expect(outcome(await bruno.patch(one(terms.id), edit))).toBe(
      '409 CONFLICT',
    );
  });

  it('duas pessoas publicam juntas, e valem a de número maior', async () => {
    const path = '/platform/documents/TERMS_OF_USE/versions';
    const { create } = t.prisma.legalDocumentVersion;
    t.prisma.legalDocumentVersion.create = duplicate;
    expect(message(await bruno.post(path, VERSION))).toMatch(
      /^Outra versão deste documento/,
    );
    t.prisma.legalDocumentVersion.create = create;
    expect(outcome(await bruno.post(path, { ...VERSION, body: 7 }))).toBe(
      '400 VALIDATION_ERROR',
    );
    const [first] = documents();
    t.prisma.legalDocumentVersion.put({ ...first, id: ana.id, version: 2 });
    const { body } = await bruno.get('/platform/documents');
    const [{ versions }] = body as unknown as { versions: object[] }[];
    expect(versions).toMatchObject([
      { version: 2, status: 'IN_FORCE' },
      { version: 1, status: 'REPLACED' },
    ]);
  });

  it('a do link é das pacientes, e a sem versão não tem aceites', async () => {
    for (const kind of ['LINK_PRIVACY_POLICY', 'TERMS_OF_USE']) {
      expect(
        (await bruno.get(`/platform/documents/${kind}/acceptances`)).body,
      ).toEqual({ clinics: [] });
    }
  });

  it('conta cada pessoa uma vez, e diz só o que mudou', () => {
    const person = (userId: string, acceptedAt: Date | null) => ({
      ...{ userId, name: userId, role: 'OWNER' as const, isHolder: true },
      ...{ acceptedAt, lastAccessAt: null },
    });
    const of = (...people: ReturnType<typeof person>[]) => ({
      ...{ id: 'c', name: 'c', holderName: null, situation: 'ACTIVE' as const },
      accepted: people.filter((item) => item.acceptedAt).length,
      ...{ total: people.length, people },
    });
    const now = new Date();
    expect(
      totalsOf([
        of(person('a', now), person('b', null)),
        of(person('a', now)),
        of(person('c', null)),
      ]),
    ).toEqual({
      ...{ people: 3, acceptedPeople: 1, clinics: 3 },
      ...{ completeClinics: 1, partialClinics: 1, emptyClinics: 1 },
    });
    const before = { ...VERSION, changeItems: [...VERSION.changeItems] };
    expect(changedFields(before, { ...VERSION, body: 'Novo' })).toEqual({
      body: { from: 'Texto', to: 'Novo' },
    });
  });
});
