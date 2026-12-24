import { randomUUID } from 'node:crypto';
import {
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { Browser, outcome } from '../../test/auth/browser';
import type { SubscriptionView } from './subscription.service';

const DAY = 24 * 60 * 60_000;
let t: AuthApp;
let clinic: { id: string; name: string };
let plan: Record<string, unknown>;
let holder: Record<string, unknown> & { id: string };
let bia: Record<string, unknown> & { id: string };
let caio: Record<string, unknown> & { id: string };
let invite: Record<string, unknown> & { id: string };
let asAna: Browser;
let ips = 0;

const enter = async (email: string) => {
  const browser = new Browser(t.app, `198.51.100.${(ips += 1)}`);
  expect(outcome(await browser.login(email, PASSWORD))).toBe('200');
  return browser;
};
const add = (name: string, role: 'OWNER' | 'RECEPTION' | 'PROFESSIONAL') => {
  const user = t.person({ email: `${name}@exemplo.com` });
  t.prisma.user.rows.at(-1)!.name = name;
  const member = t.join(user.id, clinic.id, role) as typeof bia;
  if (name !== 'ana') member.isHolder = false;
  return member;
};

/** 4 vagas: a Ana, a Bia, o Caio e um convite. */
beforeEach(async () => {
  freezeClock();
  ips = 0;
  t = await createAuthApp();
  clinic = t.clinic('Clínica Modelo');
  t.prisma.priceTable.put({
    ...{ id: 'precos', baseMonthlyCents: 7990, seatMonthlyCents: 2290 },
    ...{ semiannualDiscountPct: 10, annualDiscountPct: 25 },
  });
  plan = t.prisma.subscription.put({
    ...{ clinicId: clinic.id, status: 'ACTIVE', cycle: 'MONTHLY', seats: 4 },
    priceTableId: 'precos',
  });
  holder = add('ana', 'OWNER');
  holder.alsoAttends = true;
  bia = add('bia', 'PROFESSIONAL');
  caio = add('caio', 'PROFESSIONAL');
  invite = t.prisma.clinicInvite.put({
    ...{ clinicId: clinic.id, name: 'Davi', email: 'davi@exemplo.com' },
    ...{ role: 'PROFESSIONAL', alsoAttends: false, invitedById: holder.userId },
    expiresAt: new Date(Date.now() + 7 * DAY),
  }) as typeof invite;
  asAna = await enter('ana@exemplo.com');
});
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
});

const view = async (from = asAna) =>
  (await from.get('/subscription')).body as unknown as SubscriptionView;
const change = (
  seats: number,
  release: { kind: string; id: string }[] = [],
  currentSeats = plan.seats,
) => asAna.post('/subscription/seats', { seats, currentSeats, release });
const lock = () =>
  Object.assign(plan, {
    status: 'READ_ONLY',
    pastDueSince: new Date(Date.now() - 10 * DAY),
    readOnlySince: new Date(Date.now() - 3 * DAY),
  });
const audited = () =>
  t.prisma.auditLog.rows
    .map(({ action }) => String(action))
    .filter((action) => !action.startsWith('access.'));

describe('ver o plano', () => {
  it('mostra a situação, os valores e quem ocupa as vagas', async () => {
    expect(await view()).toMatchObject({
      ...{ situation: 'ACTIVE', holderName: 'ana', cycle: 'MONTHLY' },
      ...{ baseCents: 7990, seatCents: 2290, seats: 4 },
      ...{ readOnlySince: null, readOnlyBecause: null },
      seatHolders: [
        { kind: 'member', name: 'ana', role: 'OWNER', isMe: true },
        { kind: 'member', name: 'bia', isMe: false },
        { kind: 'member', name: 'caio' },
        { kind: 'invite', name: 'Davi' },
      ],
    });
  });

  it('diz desde quando está travada, mesmo antes de a tarefa gravar', async () => {
    const trialEndsAt = new Date(Date.now() - 1);
    Object.assign(plan, { status: 'TRIAL', trialEndsAt });
    expect(await view()).toMatchObject({
      ...{ situation: 'READ_ONLY', readOnlyBecause: 'TRIAL' },
      readOnlySince: new Date(Date.now()).toISOString(),
    });
    lock();
    expect(await view()).toMatchObject({ readOnlyBecause: 'PAST_DUE' });
  });

  it('outro dono vê e não muda; o resto da equipe nem vê', async () => {
    add('paulo', 'OWNER');
    add('fe', 'RECEPTION');
    const asPaulo = await enter('paulo@exemplo.com');
    expect((await view(asPaulo)).seats).toBe(4);
    const body = { seats: 5, currentSeats: 4, release: [] };
    expect(outcome(await asPaulo.post('/subscription/seats', body))).toBe(
      '403 FORBIDDEN',
    );
    const asFe = await enter('fe@exemplo.com');
    expect(outcome(await asFe.get('/subscription'))).toBe('403 FORBIDDEN');
  });

  it('o aviso do teste é dispensado só para quem pede', async () => {
    Object.assign(plan, {
      ...{ status: 'TRIAL', trialEndsAt: new Date(Date.now() + 2 * DAY) },
    });
    add('paulo', 'OWNER');
    const asPaulo = await enter('paulo@exemplo.com');
    const set = (dismissed: boolean) =>
      asAna.post('/subscription/trial-notice', { dismissed });

    expect((await set(true)).body.isTrialNoticeDismissed).toBe(true);
    expect((await view(asPaulo)).isTrialNoticeDismissed).toBe(false);
    // O teste prorrogado traz o aviso de volta.
    plan.trialEndsAt = new Date(Date.now() + 5 * DAY);
    expect((await view()).isTrialNoticeDismissed).toBe(false);
    expect((await set(true)).body.isTrialNoticeDismissed).toBe(true);
    expect((await set(false)).body.isTrialNoticeDismissed).toBe(false);
  });
});

describe('mudar as vagas', () => {
  it('aumenta e diminui até as que estão em uso', async () => {
    expect((await change(6)).body.seats).toBe(6);
    expect((await change(4)).body.seats).toBe(4);
    const refused = await change(3);
    expect(outcome(refused)).toBe('409 CONFLICT');
    expect(refused.body.error?.message).toBe(
      '4 vagas estão em uso. Libere 1 em Usuários e tente de novo.',
    );
    expect(t.prisma.seatChange.rows).toMatchObject([
      { fromSeats: 4, toSeats: 6, source: 'OWNER' },
      { fromSeats: 6, toSeats: 4 },
    ]);
    expect(audited()).toEqual(['clinic.seats_changed', 'clinic.seats_changed']);
  });

  it('repetir não muda nada, e a tela velha é recusada', async () => {
    await change(5);
    expect(outcome(await change(5, [], 4))).toBe('200');
    expect(outcome(await change(7, [], 4))).toBe('409 CONFLICT');
    expect(plan.seats).toBe(5);
    expect(t.prisma.seatChange.rows).toHaveLength(1);
    expect(outcome(await change(0))).toBe('400 VALIDATION_ERROR');
  });
});

describe('em somente leitura', () => {
  beforeEach(lock);
  const member = ({ id }: { id: string }) => ({ kind: 'member', id });

  it('só diminui, e pede quem perde a agenda', async () => {
    expect(outcome(await change(5))).toBe('409 CONFLICT');
    expect(outcome(await change(3))).toBe('409 CONFLICT');
    expect(outcome(await change(3, [member(bia), member(caio)]))).toBe(
      '409 CONFLICT',
    );
    expect(outcome(await change(3, [member({ id: randomUUID() })]))).toBe(
      '409 CONFLICT',
    );
    expect(plan.seats).toBe(4);
    expect(bia.isActive).toBe(true);
  });

  it('o dono deixa de atender, a profissional sai e o convite cai', async () => {
    const answer = await change(1, [
      member(holder),
      member(bia),
      { kind: 'invite', id: invite.id },
    ]);
    expect(answer.body).toMatchObject({
      seats: 1,
      seatHolders: [{ name: 'caio' }],
    });
    expect(holder).toMatchObject({ isActive: true, alsoAttends: false });
    expect(bia).toMatchObject({
      ...{ isActive: false, deactivatedById: holder.userId },
    });
    expect(invite.status).toBe('CANCELED');
    expect(audited().sort()).toEqual([
      'clinic.seats_changed',
      'team.attendance_changed',
      'team.invite_canceled',
      'team.member_deactivated',
    ]);
  });

  it('Usuários e a titularidade ficam travados; a conta, não', async () => {
    const invited = await asAna.post('/team/invites', {
      ...{ name: 'Eva', email: 'eva@exemplo.com', role: 'RECEPTION' },
    });
    expect(outcome(invited)).toBe('403 CLINIC_READ_ONLY');
    expect(outcome(await asAna.get('/team'))).toBe('200');
    expect(outcome(await asAna.get('/ownership'))).toBe('200');
    expect(
      outcome(
        await asAna.post('/subscription/trial-notice', { dismissed: true }),
      ),
    ).toBe('403 CLINIC_READ_ONLY');
  });

  it('cancelada, nem as vagas mudam', async () => {
    Object.assign(plan, {
      ...{ status: 'CANCELED', cancelEffectiveAt: new Date() },
      purgeAt: new Date(Date.now() + 90 * DAY),
    });
    const answer = await change(3, [member(bia)]);
    expect(outcome(answer)).toBe('403 CLINIC_READ_ONLY');
    expect(answer.body.error?.message).toMatch(/^A assinatura foi cancelada/);
  });
});

describe('clínica bloqueada', () => {
  const block = () =>
    Object.assign(t.prisma.clinic.rows[0], { blockedAt: new Date() });

  it('quem está com o sistema aberto sai no próximo pedido', async () => {
    expect(outcome(await asAna.get('/team'))).toBe('200');
    block();
    expect(outcome(await asAna.get('/team'))).toBe('403 CLINIC_BLOCKED');
    expect(outcome(await asAna.get('/subscription'))).toBe(
      '403 CLINIC_BLOCKED',
    );
    expect((await asAna.get('/auth/session')).body).toMatchObject({
      pending: 'CLINIC_BLOCKED',
      blocked: { since: new Date().toISOString(), holderName: 'ana' },
      clinics: [{ situation: 'BLOCKED' }],
    });
  });

  it('sem titular, a tela não inventa um nome', async () => {
    holder.isHolder = false;
    expect((await asAna.get('/subscription')).body.holderName).toBeNull();
    block();
    expect((await asAna.get('/auth/session')).body.blocked).toMatchObject({
      holderName: null,
    });
  });

  it('quem tem outra clínica troca para ela', async () => {
    const other = t.clinic('Outra');
    t.join(String(holder.userId), other.id);
    block();
    const answer = await asAna.post('/auth/clinic', { clinicId: other.id });
    expect(answer.body).toMatchObject({ pending: null, blocked: null });
  });
});
