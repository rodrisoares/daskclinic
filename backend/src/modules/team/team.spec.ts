import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  advance,
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { Browser, outcome } from '../../test/auth/browser';
import { generateTotpSecret, totpCodeAt } from '../auth/two-factor/totp';
import { sealTotpSecret } from '../auth/two-factor/totp-secret';
import type { InviteView, MemberView, TeamView } from './team-view.service';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const NEW_PASSWORD = 'Outra-senha2';
const TEMP = 'Provisoria#3';
import { TeamService } from './team.service';

type Row = Record<string, unknown>;
let t: AuthApp;
let clinic: { id: string; name: string };
let versionIds: string[];
/** O titular e um dono que não é. */
let ana: { id: string; email: string };
let paulo: { id: string; email: string };
let browser: Browser;
let asPaulo: Browser;

const enter = async (email: string, password = PASSWORD) => {
  const other = new Browser(t.app, `198.51.100.${(ips += 1)}`);
  const res = await other.login(email, password);
  expect(outcome(res)).toBe('200');
  return other;
};
let ips = 0;

beforeEach(async () => {
  freezeClock();
  ips = 0;
  t = await createAuthApp();
  clinic = t.clinic('Clínica Modelo');
  versionIds = ['TERMS_OF_USE', 'PRIVACY_POLICY'].map((kind) => {
    const id = randomUUID();
    t.prisma.legalDocumentVersion.put({
      ...{ id, kind, version: 1, effectiveAt: new Date(0) },
    });
    return id;
  });
  t.prisma.priceTable.put({
    ...{ id: 'precos', baseMonthlyCents: 7990, seatMonthlyCents: 2290 },
    semiannualDiscountPct: 10,
    annualDiscountPct: 25,
  });
  t.prisma.subscription.put({
    ...{ clinicId: clinic.id, status: 'ACTIVE', cycle: 'MONTHLY', seats: 2 },
    priceTableId: 'precos',
  });
  ana = t.person({ email: 'ana@exemplo.com' });
  t.join(ana.id, clinic.id);
  paulo = t.person({ email: 'paulo@exemplo.com' });
  Object.assign(t.join(paulo.id, clinic.id), { isHolder: false });
  for (const { id } of [ana, paulo]) accept(id);
  browser = await enter(ana.email);
  asPaulo = await enter(paulo.email);
});
afterEach(async () => {
  jest.restoreAllMocks();
  await t.app.close();
  jest.useRealTimers();
});

const accept = (userId: string) =>
  versionIds.forEach((versionId) =>
    t.prisma.legalAcceptance.put({ versionId, userId, clinicId: clinic.id }),
  );
/** Alguém que já está na equipe. */
const member = (
  role: 'RECEPTION' | 'PROFESSIONAL',
  email = `${role.toLowerCase()}@exemplo.com`,
) => {
  const user = t.person({ email });
  accept(user.id);
  return {
    user,
    row: t.join(user.id, clinic.id, role) as { id: string } & Row,
  };
};
const team = async (from = browser) =>
  (await from.get('/team')).body as unknown as TeamView;
const invite = (extra: object = {}, from = browser) =>
  from.post('/team/invites', {
    name: ' Marina  Castro ',
    email: ' Marina@Exemplo.com ',
    role: 'PROFESSIONAL',
    ...extra,
  });
const act = (id: string, action: string, body: object = {}, from = browser) =>
  from.post(`/team/members/${id}/${action}`, body);
const edit = (id: string, body: object, from = browser) =>
  from.patch(`/team/members/${id}`, { password: PASSWORD, ...body });
const lastInvite = async (): Promise<InviteView> => {
  const { invites } = await team();
  return invites[invites.length - 1];
};
const mailTo = async (to: string) => {
  await t.settle();
  return t.sent.filter((mail) => mail.to === to).at(-1);
};
const inviteToken = async (to = 'marina@exemplo.com') =>
  /convite#token=(\S+)/.exec((await mailTo(to))?.text ?? '')?.[1] ?? '';
const actions = () => t.prisma.auditLog.rows.map(({ action }) => action);
const bells = async (userId: string) => {
  await t.settle();
  return t.prisma.notification.rows
    .filter((row) => row.userId === userId)
    .map(({ title, body }) => `${String(title)}: ${String(body)}`);
};

describe('a tela', () => {
  it('traz as pessoas, os convites, as vagas e os valores', async () => {
    member('PROFESSIONAL');
    await invite();
    const view = await team();
    expect(view.seats).toEqual({
      total: 2,
      used: 2,
      monthlyCents: 10280,
      nextMonthlyCents: 12570,
      isTrial: false,
    });
    expect(view.members.map((item) => [item.email, item.role])).toEqual([
      ['ana@exemplo.com', 'OWNER'],
      ['paulo@exemplo.com', 'OWNER'],
      ['professional@exemplo.com', 'PROFESSIONAL'],
    ]);
    expect(view.members[0]).toMatchObject({ isMe: true, isHolder: true });
    expect(view.invites).toMatchObject([
      { name: 'Marina Castro', takesSeat: true, isExpired: false },
    ]);
    expect(JSON.stringify(view)).not.toMatch(/hash|token/i);
  });

  it.each(['RECEPTION', 'PROFESSIONAL'] as const)(
    '%s não entra em nenhuma rota da equipe',
    async (role) => {
      const { user } = member(role);
      const other = await enter(user.email);
      for (const res of [
        await other.get('/team'),
        await invite({}, other),
        await other.post('/team/seats', { seats: 3 }),
        await other.post('/team/attendance', { alsoAttends: true }),
      ]) {
        expect(outcome(res)).toBe('403 FORBIDDEN');
      }
    },
  );

  it('uma pessoa de outra clínica não é achada', async () => {
    const other = t.clinic('Outra');
    const stranger = t.person();
    const row = t.join(stranger.id, other.id, 'RECEPTION');
    expect(outcome(await act(row.id as string, 'deactivate'))).toBe(
      '404 NOT_FOUND',
    );
    expect(row.isActive).toBe(true);
  });
});

describe('convidar', () => {
  it('manda o link, sem guardar o segredo, e registra', async () => {
    expect(outcome(await invite())).toBe('200');
    const mail = await mailTo('marina@exemplo.com');
    expect(mail?.subject).toBe('Ana Lima convidou você para a Clínica Modelo');
    expect(mail?.text).toContain('como profissional');
    expect(mail?.text).toContain('vale até 29/12/2026');
    const token = await inviteToken();
    expect(token.length).toBeLessThanOrEqual(100);
    expect(JSON.stringify(t.prisma.clinicInvite.rows)).not.toContain(token);
    expect(actions()).toContain('team.invited');
  });

  it.each([
    [{ name: ' ' }, 'name'],
    [{ email: 'x' }, 'email'],
    [{ role: 'ADMIN' }, 'role'],
  ])('recusa %j', async (extra, field) => {
    const res = await invite(extra);
    expect(outcome(res)).toBe('400 VALIDATION_ERROR');
    expect(Object.keys(res.body.error?.details.fields as object)).toEqual([
      field,
    ]);
  });

  it('não repete quem já está na equipe, foi desativado ou tem convite', async () => {
    const { user, row } = member('RECEPTION');
    expect(outcome(await invite({ email: user.email }))).toBe(
      '409 ALREADY_EXISTS',
    );
    row.isActive = false;
    expect(outcome(await invite({ email: user.email }))).toBe(
      '409 ALREADY_EXISTS',
    );
    await invite();
    advance(8 * DAY);
    browser = await enter(ana.email);
    expect(outcome(await invite())).toBe('409 ALREADY_EXISTS');
  });

  it('sem vaga, recusa quem tem agenda e aceita a recepção', async () => {
    member('PROFESSIONAL', 'a@exemplo.com');
    member('PROFESSIONAL', 'b@exemplo.com');
    const res = await invite();
    expect(outcome(res)).toBe('409 NO_FREE_SEAT');
    expect(res.body.error?.message).toBe('Sem vaga livre: 2 de 2 em uso.');
    expect(outcome(await invite({ role: 'RECEPTION' }))).toBe('200');
    expect(
      outcome(await invite({ email: 'c@exemplo.com', role: 'OWNER' })),
    ).toBe('200');
    expect(
      outcome(
        await invite({
          email: 'd@exemplo.com',
          role: 'OWNER',
          alsoAttends: true,
        }),
      ),
    ).toBe('409 NO_FREE_SEAT');
  });

  it('só o titular convida donos e cuida do convite de um', async () => {
    expect(outcome(await invite({ role: 'OWNER' }, asPaulo))).toBe(
      '403 FORBIDDEN',
    );
    await invite({ role: 'OWNER' });
    const { id } = await lastInvite();
    for (const res of [
      await asPaulo.post(`/team/invites/${id}/resend`),
      await asPaulo.del(`/team/invites/${id}`),
      await asPaulo.patch(`/team/invites/${id}`, {
        name: 'X',
        password: PASSWORD,
      }),
    ]) {
      expect(outcome(res)).toBe('403 FORBIDDEN');
    }
  });

  it('reenviar troca o link, espera 60 segundos e para em 3 por hora', async () => {
    await invite();
    const { id } = await lastInvite();
    const resend = () => browser.post(`/team/invites/${id}/resend`);
    const first = await inviteToken();
    expect(outcome(await resend())).toBe('429 RATE_LIMITED');
    advance(MINUTE);
    expect(outcome(await resend())).toBe('200');
    expect(outcome(await preview(first))).toBe('400 INVITE_INVALID');
    expect(outcome(await preview(await inviteToken()))).toBe('200');
    advance(MINUTE);
    expect(outcome(await resend())).toBe('200');
    advance(MINUTE);
    const full = await resend();
    expect(outcome(full)).toBe('429 RATE_LIMITED');
    expect(full.body.error?.message).toContain('3 convites');
    advance(HOUR);
    browser = await enter(ana.email);
    expect(outcome(await resend())).toBe('200');
  });

  it('o vencido solta a vaga, e o convite novo precisa de uma', async () => {
    await invite();
    const { id } = await lastInvite();
    member('PROFESSIONAL', 'a@exemplo.com');
    advance(7 * DAY);
    browser = await enter(ana.email);
    expect((await team()).seats.used).toBe(1);
    const { row } = member('PROFESSIONAL', 'b@exemplo.com');
    const resend = () => browser.post(`/team/invites/${id}/resend`);
    expect(outcome(await resend())).toBe('409 NO_FREE_SEAT');
    row.isActive = false;
    expect(outcome(await resend())).toBe('200');
    expect((await lastInvite()).isExpired).toBe(false);
  });

  it('cancelar mata o link e libera a vaga', async () => {
    await invite();
    const token = await inviteToken();
    const { id } = await lastInvite();
    const res = await browser.del(`/team/invites/${id}`);
    expect((res.body as unknown as TeamView).seats.used).toBe(0);
    expect((res.body as unknown as TeamView).invites).toEqual([]);
    expect(outcome(await preview(token))).toBe('400 INVITE_INVALID');
    expect(outcome(await browser.del(`/team/invites/${id}`))).toBe(
      '400 INVITE_INVALID',
    );
  });

  it('corrigir o e-mail pede a senha e manda um convite novo', async () => {
    await invite();
    const token = await inviteToken();
    const { id } = await lastInvite();
    const update = (body: object) => browser.patch(`/team/invites/${id}`, body);
    expect(
      outcome(await update({ email: 'certa@exemplo.com', password: 'errada' })),
    ).toBe('400 INVALID_PASSWORD');
    expect(
      outcome(await update({ email: 'certa@exemplo.com', password: PASSWORD })),
    ).toBe('200');
    expect(outcome(await preview(token))).toBe('400 INVITE_INVALID');
    expect(outcome(await preview(await inviteToken('certa@exemplo.com')))).toBe(
      '200',
    );
    // Só o nome não manda nada.
    const sent = t.sent.length;
    await update({ name: 'Marina C.', password: PASSWORD });
    await t.settle();
    expect(t.sent).toHaveLength(sent);
    expect((await lastInvite()).name).toBe('Marina C.');
    expect(
      outcome(await update({ email: ana.email, password: PASSWORD })),
    ).toBe('409 ALREADY_EXISTS');
  });
});

const guest = () => new Browser(t.app, '203.0.113.99');
const preview = (token: string) =>
  guest().post('/auth/invite/preview', { token });
const acceptNew = (token: string, extra: object = {}, from = guest()) =>
  from.post('/auth/invite/accept', {
    ...{ token, name: 'Marina Castro', password: NEW_PASSWORD },
    acceptedVersionIds: versionIds,
    ...extra,
  });
const acceptOld = (token: string, extra: object = {}, from = guest()) =>
  from.post('/auth/invite/accept-with-account', {
    ...{ token, password: PASSWORD, acceptedVersionIds: versionIds },
    ...extra,
  });

describe('aceitar', () => {
  it('mostra o convite a quem tem o link', async () => {
    await invite();
    const { body } = await preview(await inviteToken());
    expect(body).toMatchObject({
      clinicName: 'Clínica Modelo',
      inviterName: 'Ana Lima',
      role: 'PROFESSIONAL',
      email: 'marina@exemplo.com',
      isExpired: false,
      hasAccount: false,
      legalVersionIds: versionIds,
    });
  });

  it.each([
    { status: 'READ_ONLY', blockedAt: null },
    { status: 'CANCELED', blockedAt: null },
    { status: 'ACTIVE', blockedAt: new Date() },
  ])('com a clínica parada (%j), só dá para recusar', async (state) => {
    await invite();
    const token = await inviteToken();
    t.prisma.subscription.rows[0].status = state.status;
    t.prisma.clinic.rows[0].blockedAt = state.blockedAt;
    expect((await preview(token)).body.isClinicLocked).toBe(true);
    const refused = await acceptNew(token);
    expect(outcome(refused)).toBe('403 CLINIC_READ_ONLY');
    expect(refused.body.error?.message).toBe(
      'A clínica não está aceitando convites agora. Fale com quem convidou você.',
    );
    expect(outcome(await acceptOld(token))).toBe('403 CLINIC_READ_ONLY');
    expect(outcome(await guest().post('/auth/invite/decline', { token }))).toBe(
      '204',
    );
  });

  it.each(['x', `${randomUUID()}.abc`, '.', '../..'])(
    'recusa o link %j',
    async (token) => {
      expect(outcome(await preview(token))).toBe('400 INVITE_INVALID');
    },
  );

  it('cria a conta, entra na clínica, grava os aceites e avisa no sino', async () => {
    await invite();
    const token = await inviteToken();
    const mails = t.sent.length;
    const from = guest();
    const res = await acceptNew(token, {}, from);
    expect(outcome(res)).toBe('200');
    expect(res.body.session).toMatchObject({
      pending: null,
      activeClinicId: clinic.id,
      user: { name: 'Marina Castro', email: 'marina@exemplo.com' },
      clinics: [{ role: 'PROFESSIONAL' }],
    });
    expect(outcome(await from.get('/auth/session'))).toBe('200');
    expect(await bells(ana.id)).toEqual([
      'Convite aceito: Marina Castro aceitou o convite e já faz parte da equipe.',
    ]);
    expect(t.sent).toHaveLength(mails);
    const view = await team();
    expect(view.invites).toEqual([]);
    expect(view.seats.used).toBe(1);
    expect(outcome(await acceptNew(token))).toBe('400 INVITE_INVALID');
  });

  it('exige as versões de agora, e só as duas', async () => {
    await invite();
    const token = await inviteToken();
    for (const acceptedVersionIds of [[], [versionIds[0]], [randomUUID()]]) {
      expect(outcome(await acceptNew(token, { acceptedVersionIds }))).toBe(
        '409 LEGAL_VERSION_OUTDATED',
      );
    }
    expect(outcome(await acceptNew(token, { password: 'fraca' }))).toBe(
      '400 VALIDATION_ERROR',
    );
  });

  it('com conta, pede a senha e soma a clínica às outras', async () => {
    const owner = t.owner({ email: 'marina@exemplo.com' });
    await invite();
    const token = await inviteToken();
    expect((await preview(token)).body.hasAccount).toBe(true);
    expect(outcome(await acceptNew(token))).toBe('409 EMAIL_HAS_ACCOUNT');
    expect(outcome(await acceptOld(token, { password: 'errada' }))).toBe(
      '401 INVALID_CREDENTIALS',
    );
    const res = await acceptOld(token);
    expect(outcome(res)).toBe('200');
    expect(res.body.session?.clinics).toHaveLength(2);
    expect(res.body.session?.user.id).toBe(owner.id);
  });

  it('entra mesmo quem não está em clínica nenhuma', async () => {
    t.person({ email: 'marina@exemplo.com' });
    await invite();
    const token = await inviteToken();
    expect(outcome(await guest().login('marina@exemplo.com', PASSWORD))).toBe(
      '403 ACCOUNT_DISABLED',
    );
    expect(outcome(await acceptOld(token))).toBe('200');
    expect(outcome(await guest().login('marina@exemplo.com', PASSWORD))).toBe(
      '200',
    );
  });

  it('com 2FA, só entra na equipe depois do código', async () => {
    const user = t.person({ email: 'marina@exemplo.com' });
    const secret = generateTotpSecret();
    t.prisma.userTwoFactor.put({
      ...{ userId: user.id, enabledAt: new Date(), lastUsedStep: null },
      secretEncrypted: sealTotpSecret(user.id, secret),
      recoveryCodeHashes: [],
    });
    await invite();
    const token = await inviteToken();
    const { body } = await acceptOld(token);
    expect(body.status).toBe('TWO_FACTOR');
    expect((await team()).invites).toHaveLength(1);
    // O vale do convite não abre o login comum.
    expect(
      outcome(
        await guest().post('/auth/login/code', {
          ticket: body.ticket,
          code: '000000',
        }),
      ),
    ).toBe('403 ACCOUNT_DISABLED');
    const second = (await acceptOld(token)).body;
    const res = await guest().post('/auth/invite/accept-with-code', {
      ...{ token, ticket: second.ticket },
      code: totpCodeAt(secret, Date.now()),
      acceptedVersionIds: versionIds,
    });
    expect(outcome(res)).toBe('200');
    expect(res.body.session?.activeClinicId).toBe(clinic.id);
    expect((await team()).invites).toEqual([]);
  });

  it('duas respostas ao mesmo tempo: só a primeira vale', async () => {
    await invite();
    const token = await inviteToken();
    const decline = () => guest().post('/auth/invite/decline', { token });
    const outcomes = (await Promise.all([decline(), decline()])).map(outcome);
    expect(outcomes.sort()).toEqual(['204', '400 INVITE_INVALID']);
  });

  it('quem já entrou por outro caminho não aceita de novo', async () => {
    const user = t.person({ email: 'marina@exemplo.com' });
    await invite();
    const token = await inviteToken();
    t.join(user.id, clinic.id, 'RECEPTION');
    expect(outcome(await acceptOld(token))).toBe('409 CONFLICT');
  });

  it('desativada depois do convite, a pessoa volta ao aceitar', async () => {
    const user = t.person({ email: 'marina@exemplo.com' });
    await invite();
    const token = await inviteToken();
    const row = t.join(user.id, clinic.id, 'RECEPTION');
    row.isActive = false;
    expect(outcome(await acceptOld(token))).toBe('200');
    expect(row).toMatchObject({ isActive: true, role: 'PROFESSIONAL' });
  });

  it('a equipe da plataforma não entra em clínicas', async () => {
    t.person({ email: 'marina@exemplo.com', platformRole: 'ATTENDANT' });
    await invite();
    const res = await acceptOld(await inviteToken());
    expect(outcome(res)).toBe('403 FORBIDDEN');
    expect((await team()).invites).toHaveLength(1);
  });

  it('recusar tira da lista e avisa no sino e por e-mail', async () => {
    await invite({ role: 'RECEPTION' });
    const token = await inviteToken();
    const decline = () => guest().post('/auth/invite/decline', { token });
    expect(outcome(await decline())).toBe('204');
    const text = 'Marina Castro recusou o convite de recepção.';
    expect(await bells(ana.id)).toEqual([`Convite recusado: ${text}`]);
    expect((await mailTo(ana.email))?.text).toContain(text);
    expect((await team()).invites).toEqual([]);
    expect(outcome(await decline())).toBe('400 INVITE_INVALID');
  });

  it('vencido, só pede outro, e o pedido avisa uma vez', async () => {
    await invite({}, asPaulo);
    const token = await inviteToken();
    const ask = () => guest().post('/auth/invite/request-new', { token });
    expect(outcome(await ask())).toBe('400 INVITE_INVALID');
    advance(7 * DAY);
    expect((await preview(token)).body).toMatchObject({
      isExpired: true,
      hasRequestedNew: false,
    });
    expect(outcome(await acceptNew(token))).toBe('409 INVITE_EXPIRED');
    // Quem convidou saiu da equipe: o aviso vai para o titular.
    for (const row of t.prisma.clinicMember.rows) {
      if (row.userId === paulo.id) row.isActive = false;
    }
    expect(outcome(await ask())).toBe('204');
    expect(outcome(await ask())).toBe('204');
    expect(await bells(paulo.id)).toEqual([]);
    expect(await bells(ana.id)).toEqual([
      'Pedido de convite novo: O convite de Marina Castro venceu, e a pessoa pediu outro.',
    ]);
    expect((await preview(token)).body.hasRequestedNew).toBe(true);
    browser = await enter(ana.email);
    expect((await lastInvite()).newInviteRequestedAt).not.toBeNull();
    // Depois de pedir, ainda dá para recusar.
    expect(outcome(await guest().post('/auth/invite/decline', { token }))).toBe(
      '204',
    );
  });
});

describe('criar com senha temporária', () => {
  const create = (extra: object = {}, from = browser) =>
    from.post('/team/members', {
      ...{ name: 'Lucas Pereira', email: 'lucas@exemplo.com' },
      ...{ role: 'RECEPTION', tempPassword: TEMP },
      ...extra,
    });
  const lucas = async () =>
    (await team()).members.find(({ email }) => email === 'lucas@exemplo.com');

  it('vale 24 horas, e a troca é obrigatória', async () => {
    expect(outcome(await create())).toBe('200');
    const res = await guest().login('lucas@exemplo.com', TEMP);
    expect(res.body.session?.pending).toBe('CHANGE_PASSWORD');
    expect(await lucas()).toMatchObject({
      tempPassword: { expiresAt: '2026-12-23T12:00:00.000Z' },
    });
    advance(DAY);
    expect(outcome(await guest().login('lucas@exemplo.com', TEMP))).toBe(
      '403 TEMP_PASSWORD_EXPIRED',
    );
  });

  it('vencida ou não, o dono define outra, até o primeiro acesso', async () => {
    await create();
    const { id } = (await lucas()) as MemberView;
    const other = 'Segunda#Vez4';
    expect(
      outcome(await act(id, 'temp-password', { tempPassword: other })),
    ).toBe('200');
    const from = guest();
    expect(outcome(await from.login('lucas@exemplo.com', TEMP))).toBe(
      '401 INVALID_CREDENTIALS',
    );
    await from.login('lucas@exemplo.com', other);
    expect(
      outcome(
        await from.post('/auth/password/change', {
          currentPassword: other,
          newPassword: NEW_PASSWORD,
          signOutOthers: false,
        }),
      ),
    ).toMatch(/^20/);
    expect((await lucas())?.tempPassword).toBeNull();
    expect(
      outcome(await act(id, 'temp-password', { tempPassword: other })),
    ).toBe('409 CONFLICT');
  });

  it('um e-mail que já tem conta pede o convite', async () => {
    t.owner({ email: 'lucas@exemplo.com' });
    expect(outcome(await create())).toBe('409 EMAIL_HAS_ACCOUNT');
    expect(outcome(await create({ email: ana.email }))).toBe(
      '409 ALREADY_EXISTS',
    );
    expect(outcome(await create({ tempPassword: 'fraca' }))).toBe(
      '400 VALIDATION_ERROR',
    );
    expect(outcome(await create({ role: 'OWNER' }, asPaulo))).toBe(
      '403 FORBIDDEN',
    );
  });
});

describe('papel, desativar e reativar', () => {
  it('muda o papel, avisa no sino e registra o antes e o depois', async () => {
    const { user, row } = member('PROFESSIONAL');
    expect(outcome(await act(row.id, 'role', { role: 'RECEPTION' }))).toBe(
      '200',
    );
    expect(row.role).toBe('RECEPTION');
    expect(await bells(user.id)).toEqual([
      'Seu papel mudou: Agora você é da recepção na Clínica Modelo.',
    ]);
    expect(t.prisma.auditLog.rows.at(-1)).toMatchObject({
      action: 'team.role_changed',
      details: { from: 'PROFESSIONAL', to: 'RECEPTION' },
    });
  });

  it('virar profissional precisa de vaga', async () => {
    const { row } = member('RECEPTION');
    member('PROFESSIONAL', 'a@exemplo.com');
    member('PROFESSIONAL', 'b@exemplo.com');
    expect(outcome(await act(row.id, 'role', { role: 'PROFESSIONAL' }))).toBe(
      '409 NO_FREE_SEAT',
    );
    expect(row.role).toBe('RECEPTION');
  });

  it('desativar corta o acesso na hora, e reativar devolve com um e-mail', async () => {
    const { user, row } = member('PROFESSIONAL');
    const theirs = await enter(user.email);
    expect(outcome(await act(row.id, 'deactivate'))).toBe('200');
    expect(outcome(await theirs.get('/auth/session'))).toBe(
      '401 SESSION_ENDED',
    );
    expect((await team()).seats.used).toBe(0);
    expect((await team()).members.at(-1)).toMatchObject({
      isActive: false,
      deactivated: { byName: 'Ana Lima' },
    });
    expect(await mailTo(user.email)).toBeUndefined();
    expect(outcome(await act(row.id, 'reactivate'))).toBe('200');
    expect((await mailTo(user.email))?.text).toContain(
      'O seu acesso à Clínica Modelo voltou.',
    );
    await enter(user.email);
  });

  it('reativar precisa de vaga', async () => {
    const { row } = member('PROFESSIONAL');
    row.isActive = false;
    member('PROFESSIONAL', 'a@exemplo.com');
    member('PROFESSIONAL', 'b@exemplo.com');
    expect(outcome(await act(row.id, 'reactivate'))).toBe('409 NO_FREE_SEAT');
  });

  it('donos: só o titular mexe, e ninguém mexe no titular', async () => {
    const [holder, other] = (await team()).members;
    for (const res of [
      await act(other.id, 'deactivate', {}, asPaulo),
      await act(holder.id, 'deactivate', {}, asPaulo),
      await act(other.id, 'role', { role: 'RECEPTION' }, asPaulo),
      await edit(holder.id, { name: 'X' }, asPaulo),
      await act(holder.id, 'deactivate'),
      await act(holder.id, 'role', { role: 'RECEPTION' }),
    ]) {
      expect(outcome(res)).toBe('403 FORBIDDEN');
    }
    const { row } = member('RECEPTION');
    expect(outcome(await act(row.id, 'role', { role: 'OWNER' }, asPaulo))).toBe(
      '403 FORBIDDEN',
    );
    expect(outcome(await act(other.id, 'deactivate'))).toBe('200');
  });
});

describe('editar os dados', () => {
  it('nome e celular mudam na hora, e a pessoa é avisada', async () => {
    const { user, row } = member('RECEPTION');
    expect(
      outcome(await edit(row.id, { name: 'Fernanda', password: 'errada' })),
    ).toBe('400 INVALID_PASSWORD');
    const res = await edit(row.id, {
      name: 'Fernanda Lopes',
      phone: '(11) 97654-3310',
    });
    expect((res.body as unknown as TeamView).members.at(-1)).toMatchObject({
      name: 'Fernanda Lopes',
      phone: '11976543310',
    });
    const text =
      'Ana Lima, da Clínica Modelo, mudou o seu nome e o seu celular.';
    expect((await mailTo(user.email))?.text).toContain(text);
    expect((await bells(user.id))[0]).toContain(text);
    expect(t.prisma.auditLog.rows.at(-1)?.details).toEqual({
      fields: ['name', 'phone'],
    });
  });

  it('as outras clínicas da pessoa registram, sem dizer quem fez', async () => {
    const { user, row } = member('RECEPTION');
    const other = t.clinic('Outra');
    t.join(user.id, other.id, 'RECEPTION');
    await edit(row.id, { name: 'Fernanda' });
    expect(
      t.prisma.auditLog.rows
        .filter(({ action }) => action === 'team.member_updated')
        .map(({ clinicId, actorUserId }) => [clinicId, actorUserId]),
    ).toEqual([
      [clinic.id, ana.id],
      [other.id, null],
    ]);
  });

  it('sem mudança nenhuma, não avisa nem registra', async () => {
    const { user, row } = member('RECEPTION');
    const before = t.prisma.auditLog.rows.length;
    expect(outcome(await edit(row.id, { email: user.email }))).toBe('200');
    expect(await mailTo(user.email)).toBeUndefined();
    expect(t.prisma.auditLog.rows).toHaveLength(before);
  });

  it('os próprios dados ficam no Meu perfil', async () => {
    const [holder] = (await team()).members;
    expect(outcome(await edit(holder.id, { name: 'X' }))).toBe('403 FORBIDDEN');
  });

  describe('o e-mail', () => {
    const change = async () => {
      const { user, row } = member('RECEPTION');
      const res = await edit(row.id, { email: 'nova@exemplo.com' });
      expect(outcome(res)).toBe('200');
      return { user, row };
    };
    const pendingEmail = async () =>
      (await team()).members.at(-1)?.pendingEmail;

    it('só vale depois do código, que a pessoa digita no Meu perfil', async () => {
      const { user } = await change();
      expect(await pendingEmail()).toBe('nova@exemplo.com');
      const mail = await mailTo('nova@exemplo.com');
      expect(mail?.text).toContain('/app/meu-perfil');
      const code = /^\d{6}$/m.exec(mail?.text ?? '')?.[0];
      const theirs = await enter(user.email);
      expect(
        (await theirs.get('/account/email-change')).body.pending,
      ).toMatchObject({ newEmail: 'nova@exemplo.com', attemptsLeft: 5 });
      expect(
        outcome(await theirs.post('/account/email-change/confirm', { code })),
      ).toBe('200');
      expect(await pendingEmail()).toBeNull();
      expect((await team()).members.at(-1)?.email).toBe('nova@exemplo.com');
    });

    it('vencido o código, a troca continua, e a pessoa pede outro', async () => {
      const { user } = await change();
      advance(16 * MINUTE);
      browser = await enter(ana.email);
      expect(await pendingEmail()).toBe('nova@exemplo.com');
      const theirs = await enter(user.email);
      expect(outcome(await theirs.post('/account/email-change/resend'))).toBe(
        '200',
      );
      expect((await mailTo('nova@exemplo.com'))?.text).toContain(
        '/app/meu-perfil',
      );
    });

    it('o dono cancela, e o link do "não fui eu" morre junto', async () => {
      const { user, row } = await change();
      const token = /nao-fui-eu#token=(\S+)/.exec(
        (await mailTo(user.email))?.text ?? '',
      )?.[1];
      expect(
        outcome(await browser.del(`/team/members/${row.id}/email-change`)),
      ).toBe('200');
      expect(await pendingEmail()).toBeNull();
      expect(
        outcome(await guest().post('/auth/password/not-me/preview', { token })),
      ).toBe('400 NOT_ME_LINK_INVALID');
    });

    it('o "não fui eu" só cancela a troca e avisa quem pediu', async () => {
      const { user } = await change();
      const theirs = await enter(user.email);
      const mail = await mailTo(user.email);
      expect(mail?.text).toContain('pediu para trocar o seu e-mail');
      const token = /nao-fui-eu#token=(\S+)/.exec(mail?.text ?? '')?.[1];
      // Dias depois, o link ainda vale: a troca continua aberta.
      expect(
        (await guest().post('/auth/password/not-me/preview', { token })).body,
      ).toMatchObject({
        kind: 'email-request',
        oldEmail: user.email,
        newEmail: 'nova@exemplo.com',
        requestedBy: { name: 'Ana Lima', clinicName: 'Clínica Modelo' },
      });
      const res = await guest().post('/auth/password/not-me', { token });
      expect(res.body).toEqual({ resetToken: null });
      expect(await pendingEmail()).toBeNull();
      expect(outcome(await theirs.get('/auth/session'))).toBe('200');
      expect(user.passwordLockedAt).toBeUndefined();
      expect((await bells(ana.id)).at(-1)).toContain(
        'não reconheceu a troca de e-mail',
      );
    });

    it('recusa um e-mail da equipe e respeita o limite de códigos', async () => {
      const { row } = await change();
      expect(outcome(await edit(row.id, { email: paulo.email }))).toBe(
        '409 ALREADY_EXISTS',
      );
      const res = await edit(row.id, { name: 'Novo', email: 'z@exemplo.com' });
      expect(outcome(res)).toBe('429 RATE_LIMITED');
      // A edição é uma só: o nome também não mudou.
      expect((await team()).members.at(-1)?.name).toBe('Ana Lima');
    });
  });
});

describe('desligar o 2FA', () => {
  const withTwoFactor = () => {
    const found = member('RECEPTION');
    t.prisma.userTwoFactor.put({
      userId: found.user.id,
      enabledAt: new Date(),
    });
    return found;
  };
  const disable = (id: string, password = PASSWORD, from = browser) =>
    act(id, 'two-factor/disable', { password }, from);

  it('qualquer dono desliga o da recepção, com a própria senha', async () => {
    const { user, row } = withTwoFactor();
    expect((await team()).members.at(-1)?.canResetTwoFactor).toBe(true);
    expect(outcome(await disable(row.id, 'errada', asPaulo))).toBe(
      '400 INVALID_PASSWORD',
    );
    expect(outcome(await disable(row.id, PASSWORD, asPaulo))).toBe('200');
    expect(t.prisma.userTwoFactor.rows).toEqual([]);
    expect((await mailTo(user.email))?.subject).toContain('desligada');
    expect(actions()).toContain('team.two_factor_disabled');
    expect(outcome(await disable(row.id))).toBe('409 TWO_FACTOR_NOT_ENABLED');
    row.isActive = false;
    expect(outcome(await disable(row.id))).toBe('409 CONFLICT');
  });

  it('o de quem é dono, daqui ou de outra clínica, só o suporte', async () => {
    const { user, row } = withTwoFactor();
    t.join(user.id, t.clinic('Dela').id);
    expect((await team()).members.at(-1)?.canResetTwoFactor).toBe(false);
    expect(outcome(await disable(row.id))).toBe('403 FORBIDDEN');
    const other = (await team()).members[1];
    expect(outcome(await disable(other.id))).toBe('403 FORBIDDEN');
    expect(t.prisma.userTwoFactor.rows).toHaveLength(1);
  });
});

it('repetir uma ação já feita não registra de novo', async () => {
  const { row } = member('RECEPTION');
  const before = t.prisma.auditLog.rows.length;
  for (const res of [
    await act(row.id, 'role', { role: 'RECEPTION' }),
    await act(row.id, 'reactivate'),
    await browser.del(`/team/members/${row.id}/email-change`),
    await browser.post('/team/attendance', { alsoAttends: false }),
  ]) {
    expect(outcome(res)).toBe('200');
  }
  expect(t.prisma.auditLog.rows).toHaveLength(before);
  row.isActive = false;
  expect(outcome(await act(row.id, 'deactivate'))).toBe('200');
  expect(outcome(await act(row.id, 'role', { role: 'PROFESSIONAL' }))).toBe(
    '409 CONFLICT',
  );
});

it('sem saber o aparelho nem quem desativou, a tela traz só as datas', async () => {
  const { row } = member('RECEPTION');
  const { row: gone } = member('PROFESSIONAL');
  row.lastAccessAt = new Date();
  Object.assign(gone, { isActive: false, deactivatedAt: new Date() });
  for (const item of t.prisma.clinicMember.rows) item.isHolder = false;
  const view = await team();
  expect(view.holderName).toBeNull();
  const byId = (id: string) => view.members.find((item) => item.id === id);
  expect(byId(row.id)?.lastAccess).toMatchObject({ browser: null, os: null });
  expect(byId(gone.id)?.deactivated).toMatchObject({ byName: null });
});

describe('vagas', () => {
  const increase = (seats: number, from = browser) =>
    from.post('/team/seats', { seats });

  it('o titular aumenta de uma em uma, e o histórico guarda', async () => {
    const res = await increase(3);
    expect((res.body as unknown as TeamView).seats).toMatchObject({
      total: 3,
      monthlyCents: 12570,
    });
    // Dois cliques: a segunda chamada não cria outra vaga.
    expect(outcome(await increase(3))).toBe('200');
    expect(t.prisma.seatChange.rows).toMatchObject([
      { fromSeats: 2, toSeats: 3, source: 'OWNER', changedById: ana.id },
    ]);
    expect(outcome(await increase(9))).toBe('409 CONFLICT');
    expect(outcome(await increase(1000))).toBe('400 VALIDATION_ERROR');
    expect(outcome(await increase(4, asPaulo))).toBe('403 FORBIDDEN');
  });

  it('só um dono liga o "Eu também atendo"', async () => {
    const auth = { active: { id: 'x', role: 'RECEPTION', clinic: {} } };
    await expect(
      t.app
        .get(TeamService)
        .setAttendance(auth as never, true, { ip: '' } as never),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('o "Eu também atendo" ocupa e solta a vaga', async () => {
    const attend = (alsoAttends: boolean, from = browser) =>
      from.post('/team/attendance', { alsoAttends });
    expect(outcome(await attend(true, asPaulo))).toBe('200');
    expect((await team()).seats.used).toBe(1);
    member('PROFESSIONAL');
    expect(outcome(await attend(true))).toBe('409 NO_FREE_SEAT');
    // Quem já atende não precisa de outra.
    expect(outcome(await attend(true, asPaulo))).toBe('200');
    expect(outcome(await attend(false, asPaulo))).toBe('200');
    expect((await team()).seats.used).toBe(1);
  });
});

/** O que outro dono, ou outra aba, muda entre a leitura e a gravação. */
describe('mudado no meio do pedido', () => {
  type Table = 'clinicInvite' | 'clinicMember' | 'user' | 'emailChangeRequest';
  const lose = (table: Table) =>
    jest
      .spyOn(t.prisma[table], 'updateMany')
      .mockResolvedValueOnce({ count: 0 });
  const duplicate = (table: Table) =>
    jest.spyOn(t.prisma[table], 'create').mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('repetido', {
        code: 'P2002',
        clientVersion: 'x',
      }),
    );

  it('o convite que mudou não é reenviado, corrigido nem cancelado', async () => {
    await invite();
    const { id } = await lastInvite();
    const sent = t.sent.length;
    advance(2 * MINUTE);
    const fix = (body: object) =>
      browser.patch(`/team/invites/${id}`, { password: PASSWORD, ...body });
    for (const run of [
      () => browser.post(`/team/invites/${id}/resend`),
      () => fix({ name: 'Outro Nome' }),
      () => fix({ email: 'outra@exemplo.com' }),
      () => browser.del(`/team/invites/${id}`),
    ]) {
      lose('clinicInvite');
      expect(outcome(await run())).toBe('400 INVITE_INVALID');
    }
    await t.settle();
    expect(t.sent).toHaveLength(sent);
    expect(await lastInvite()).toMatchObject({ email: 'marina@exemplo.com' });
  });

  it('salvar o convite sem mudar nada não registra nada', async () => {
    await invite();
    const { id } = await lastInvite();
    const before = t.prisma.auditLog.rows.length;
    for (const body of [
      {},
      { name: 'Marina Castro', email: 'marina@exemplo.com' },
    ]) {
      const res = await browser.patch(`/team/invites/${id}`, {
        ...{ password: PASSWORD, ...body },
      });
      expect(outcome(res)).toBe('200');
    }
    expect(t.prisma.auditLog.rows).toHaveLength(before);
  });

  it('dois donos convidam o mesmo e-mail: o segundo recebe a recusa', async () => {
    duplicate('clinicInvite');
    expect(outcome(await invite())).toBe('409 ALREADY_EXISTS');
    await t.settle();
    expect(await mailTo('marina@exemplo.com')).toBeUndefined();
  });

  it('a conta criada no meio não é tomada', async () => {
    duplicate('user');
    const res = await browser.post('/team/members', {
      ...{ name: 'Rita Nunes', email: 'rita@exemplo.com' },
      ...{ role: 'RECEPTION', tempPassword: TEMP },
    });
    expect(outcome(res)).toBe('409 EMAIL_HAS_ACCOUNT');

    await invite();
    const token = await inviteToken();
    duplicate('user');
    const accepted = await guest().post('/auth/invite/accept', {
      ...{ token, name: 'Marina', password: NEW_PASSWORD },
      acceptedVersionIds: versionIds,
    });
    expect(outcome(accepted)).toBe('409 EMAIL_HAS_ACCOUNT');
  });

  it('uma falha do banco não vira "já existe"', async () => {
    jest.spyOn(Logger.prototype, 'error').mockReturnValue();
    const fail = () =>
      jest
        .spyOn(t.prisma.user, 'create')
        .mockRejectedValueOnce(new Error('caiu'));
    fail();
    const created = await browser.post('/team/members', {
      ...{ name: 'Rita Nunes', email: 'rita@exemplo.com' },
      ...{ role: 'RECEPTION', tempPassword: TEMP },
    });
    expect(created.status).toBe(500);
    await invite();
    const token = await inviteToken();
    fail();
    const accepted = await guest().post('/auth/invite/accept', {
      ...{ token, name: 'Marina', password: NEW_PASSWORD },
      acceptedVersionIds: versionIds,
    });
    expect(accepted.status).toBe(500);
  });

  it('com senha temporária, quem atende também precisa de vaga', async () => {
    const add = (name: string, role: string, alsoAttends = false) =>
      browser.post('/team/members', {
        ...{ name, role, alsoAttends, tempPassword: TEMP },
        email: `${name.toLowerCase()}@exemplo.com`,
      });
    expect(outcome(await add('Rita', 'PROFESSIONAL'))).toBe('200');
    expect(outcome(await add('Bia', 'OWNER', true))).toBe('200');
    expect(outcome(await add('Caio', 'OWNER', true))).toBe('409 NO_FREE_SEAT');
    expect(outcome(await add('Caio', 'OWNER'))).toBe('200');
  });

  it('o papel, a saída e a volta conferem o estado na gravação', async () => {
    const { user, row } = member('RECEPTION');
    lose('clinicMember');
    expect(outcome(await act(row.id, 'role', { role: 'PROFESSIONAL' }))).toBe(
      '409 CONFLICT',
    );
    lose('clinicMember');
    expect(outcome(await act(row.id, 'deactivate'))).toBe('409 CONFLICT');
    row.isActive = false;
    lose('clinicMember');
    expect(outcome(await act(row.id, 'reactivate'))).toBe('200');
    expect(await mailTo(user.email)).toBeUndefined();
    expect(actions()).not.toContain('team.member_reactivated');
  });

  it('a pessoa trocou a senha no meio: a temporária nova não entra', async () => {
    const { user, row } = member('RECEPTION');
    Object.assign(t.prisma.user.rows.find(({ id }) => id === user.id) ?? {}, {
      mustChangePassword: true,
    });
    lose('user');
    expect(
      outcome(await act(row.id, 'temp-password', { tempPassword: TEMP })),
    ).toBe('409 CONFLICT');
  });

  it('o convite usado no meio não abre a clínica nem avisa', async () => {
    await invite();
    const token = await inviteToken();
    lose('clinicInvite');
    expect(outcome(await guest().post('/auth/invite/decline', { token }))).toBe(
      '400 INVITE_INVALID',
    );
    t.person({ email: 'marina@exemplo.com' });
    lose('clinicInvite');
    const res = await guest().post('/auth/invite/accept-with-account', {
      ...{ token, password: PASSWORD, acceptedVersionIds: versionIds },
    });
    expect(outcome(res)).toBe('400 INVITE_INVALID');
    advance(8 * DAY);
    lose('clinicInvite');
    expect(
      outcome(await guest().post('/auth/invite/request-new', { token })),
    ).toBe('204');
    expect(await bells(ana.id)).toEqual([]);
  });

  it('a conta da equipe da plataforma não entra em clínicas', async () => {
    await invite();
    const token = await inviteToken();
    t.person({ email: 'marina@exemplo.com', platformRole: 'ATTENDANT' });
    const res = await guest().post('/auth/invite/accept-with-account', {
      ...{ token, password: PASSWORD, acceptedVersionIds: versionIds },
    });
    expect(outcome(res)).toBe('403 FORBIDDEN');
    expect(t.prisma.clinicInvite.rows[0].status).toBe('PENDING');
  });

  it('sem ninguém para avisar, a recusa vale do mesmo jeito', async () => {
    await invite();
    const token = await inviteToken();
    for (const row of t.prisma.clinicMember.rows) row.isActive = false;
    expect(outcome(await guest().post('/auth/invite/decline', { token }))).toBe(
      '204',
    );
    expect(await bells(ana.id)).toEqual([]);
  });
});
