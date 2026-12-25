import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import {
  advance,
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { Browser, outcome } from '../../test/auth/browser';
import { ConfirmationService } from '../auth/confirmation.service';
import { generateTotpSecret, totpCodeAt } from '../auth/two-factor/totp';
import { sealTotpSecret } from '../auth/two-factor/totp-secret';
import { cancelOwnershipRequest } from './ownership-request';
import type { OwnershipView } from './ownership.service';
import type { TeamView } from './team-view.service';

const MINUTE = 60_000;
let t: AuthApp;
let clinic: { id: string; name: string };
let ana: { id: string; email: string };
let paulo: { id: string; email: string };
let pauloMember: Record<string, unknown> & { id: string };
let asAna: Browser;
let asPaulo: Browser;
let ips = 0;

const enter = async (email: string) => {
  const browser = new Browser(t.app, `198.51.100.${(ips += 1)}`);
  expect(outcome(await browser.login(email, PASSWORD))).toBe('200');
  return browser;
};

beforeEach(async () => {
  freezeClock();
  ips = 0;
  t = await createAuthApp();
  clinic = t.clinic('Clínica Modelo');
  t.prisma.priceTable.put({
    ...{ id: 'precos', baseMonthlyCents: 7990, seatMonthlyCents: 2290 },
    ...{ semiannualDiscountPct: 10, annualDiscountPct: 25 },
  });
  t.prisma.subscription.put({
    ...{ clinicId: clinic.id, status: 'ACTIVE', cycle: 'MONTHLY', seats: 3 },
    priceTableId: 'precos',
  });
  ana = t.person({ email: 'ana@exemplo.com' });
  t.join(ana.id, clinic.id);
  paulo = t.person({ email: 'paulo@exemplo.com' });
  t.prisma.user.rows[1].name = 'Paulo Andrade';
  pauloMember = t.join(paulo.id, clinic.id) as typeof pauloMember;
  pauloMember.isHolder = false;
  asAna = await enter(ana.email);
  asPaulo = await enter(paulo.email);
});
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
});

const view = async (from = asAna) =>
  (await from.get('/ownership')).body as unknown as OwnershipView;
const ask = (body: object = {}, from = asAna) =>
  from.post('/ownership/requests', {
    ...{ memberId: pauloMember.id, password: PASSWORD, ...body },
  });
const answer = (
  id: string | undefined,
  how: 'accept' | 'decline' | 'cancel',
  from = asPaulo,
  body: object = { password: PASSWORD },
) =>
  from.post(
    `/ownership/requests/${id ?? ''}/${how}`,
    how === 'accept' ? body : {},
  );
const openId = async () => (await view()).request?.id;
const actions = () =>
  t.prisma.auditLog.rows
    .map(({ action }) => String(action))
    .filter((action) => action.startsWith('ownership.'));
const bells = async (userId: string) => {
  await t.settle();
  return t.prisma.notification.rows
    .filter((row) => row.userId === userId)
    .map(({ body }) => body);
};
const holders = () =>
  t.prisma.clinicMember.rows
    .filter(({ isHolder }) => isHolder)
    .map(({ userId }) => userId);
const giveTwoFactor = (userId: string) => {
  const secret = generateTotpSecret();
  t.prisma.userTwoFactor.put({
    ...{ userId, secretEncrypted: sealTotpSecret(userId, secret) },
    ...{ enabledAt: new Date(), recoveryCodeHashes: [] },
  });
  return secret;
};

describe('titularidade', () => {
  it('mostra quem é titular, os outros donos e o plano', async () => {
    expect(await view()).toEqual({
      holder: {
        ...{ name: 'Ana Lima', isMe: true, alsoAttends: false, since: null },
        photo: null,
      },
      owners: [
        {
          photo: null,
          ...{ id: pauloMember.id, name: 'Paulo Andrade' },
          ...{ email: paulo.email, alsoAttends: false },
          twoFactorEnabled: false,
        },
      ],
      request: null,
      passedTo: null,
      plan: { monthlyCents: 12570, cycle: 'MONTHLY' },
    });
  });

  it('para outro dono, mostra só quem é titular', async () => {
    expect(await view(asPaulo)).toMatchObject({
      holder: { name: 'Ana Lima', isMe: false },
      ...{ owners: [], request: null, passedTo: null },
    });
    expect(outcome(await ask({}, asPaulo))).toBe('403 FORBIDDEN');
  });

  it('não abre para quem não é dono', async () => {
    const user = t.person();
    t.join(user.id, clinic.id, 'RECEPTION');
    const browser = await enter(user.email);
    expect(outcome(await browser.get('/ownership'))).toBe('403 FORBIDDEN');
  });

  it('manda o pedido por e-mail e no sino, sem mudar nada', async () => {
    expect((await ask()).body.request).toMatchObject({
      ...{ direction: 'sent', name: 'Paulo Andrade', email: paulo.email },
    });
    expect((await view(asPaulo)).request).toMatchObject({
      ...{ direction: 'received', name: 'Ana Lima' },
    });
    expect(holders()).toEqual([ana.id]);
    expect(await bells(paulo.id)).toEqual([
      'Ana Lima quer passar a titularidade da Clínica Modelo para você. Ao aceitar, você passa a cuidar do plano e dos donos.',
    ]);
    expect(await t.mails()).toEqual([
      'paulo@exemplo.com: Pedido de titularidade da Clínica Modelo',
    ]);
    expect(actions()).toEqual(['ownership.requested']);
  });

  it('só um pedido por vez, com a senha certa, para outro dono ativo', async () => {
    expect(outcome(await ask({ password: 'errada' }))).toMatch(
      /INVALID_PASSWORD/,
    );
    const mine = t.prisma.clinicMember.rows[0].id;
    expect(outcome(await ask({ memberId: mine }))).toBe('409 CONFLICT');
    expect(outcome(await ask({ memberId: randomUUID() }))).toBe('409 CONFLICT');
    expect(actions()).toEqual([]);
  });

  it('aceito com a senha: troca o titular e avisa quem passou', async () => {
    await ask();
    const id = await openId();
    expect(
      outcome(await answer(id, 'accept', asPaulo, { password: 'errada' })),
    ).toMatch(/INVALID_PASSWORD/);
    expect(holders()).toEqual([ana.id]);

    const { body } = await answer(id, 'accept');
    expect(body).toMatchObject({
      holder: { name: 'Paulo Andrade', isMe: true },
      owners: [{ name: 'Ana Lima' }],
      request: null,
    });
    expect(holders()).toEqual([paulo.id]);
    expect(await bells(ana.id)).toEqual([
      'Paulo Andrade aceitou. Agora é titular da Clínica Modelo, e você continua como dono(a).',
    ]);
    expect(await t.mails()).toContain(
      'ana@exemplo.com: Titularidade aceita na Clínica Modelo',
    );
    expect(await view()).toMatchObject({
      holder: { isMe: false, since: new Date().toISOString() },
      ...{ owners: [], request: null },
      passedTo: { name: 'Paulo Andrade' },
    });
    // A tela velha de quem pediu lê que o pedido se fechou.
    expect((await answer(id, 'cancel', asAna)).body.error?.message).toBe(
      'Este pedido não está mais aberto.',
    );
    // Repetir o aceite não muda nada.
    expect(outcome(await answer(id, 'accept'))).toBe('409 CONFLICT');
    expect(actions()).toEqual(['ownership.requested', 'ownership.accepted']);
  });

  it('o quadro de quem passou some na próxima transferência', async () => {
    await ask();
    await answer(await openId(), 'accept');
    advance(MINUTE);
    const back = (await view(asPaulo)).owners[0].id;
    await ask({ memberId: back }, asPaulo);
    const { request } = await view(asPaulo);
    await answer(request?.id, 'accept', asAna);
    expect(await view()).toMatchObject({
      holder: { name: 'Ana Lima', isMe: true },
      passedTo: null,
    });
    expect((await view(asPaulo)).passedTo).toMatchObject({ name: 'Ana Lima' });
  });

  it('recusado sem senha: avisa no sino e por e-mail', async () => {
    await ask();
    await answer(await openId(), 'decline');
    expect(holders()).toEqual([ana.id]);
    expect(await bells(ana.id)).toEqual([
      'Paulo Andrade recusou a titularidade da Clínica Modelo. Você continua titular.',
    ]);
    expect(await t.mails()).toContain(
      'ana@exemplo.com: Titularidade recusada na Clínica Modelo',
    );
    expect((await view()).request).toBeNull();
    expect(actions()).toEqual(['ownership.requested', 'ownership.declined']);
  });

  it('quem pediu já saiu da clínica: a recusa vale, sem aviso', async () => {
    await ask();
    await t.settle();
    const id = await openId();
    const before = t.sent.length;
    const [theirs] = t.prisma.clinicMember.rows;
    theirs.isActive = false;
    theirs.isHolder = false;
    pauloMember.isHolder = true;
    expect(outcome(await answer(id, 'decline'))).toBe('200');
    expect(await t.mails()).toHaveLength(before);
  });

  it('fechado por outra pessoa no meio: não há o que cancelar', async () => {
    const tx = {
      ownershipTransfer: {
        findFirst: () => Promise.resolve({ id: 'pedido' }),
        updateMany: () => Promise.resolve({ count: 0 }),
      },
    } as unknown as Prisma.TransactionClient;
    const who = { clinicId: 'c', toUserId: 'p' };
    expect(await cancelOwnershipRequest(tx, who)).toBeNull();
  });

  it('cancelado: avisa só no sino, e o pedido não vale mais', async () => {
    await ask();
    const id = await openId();
    // Cada lado só faz o que é dele.
    expect(outcome(await answer(id, 'cancel', asPaulo))).toBe('409 CONFLICT');
    expect(outcome(await answer(id, 'decline', asAna))).toBe('409 CONFLICT');
    expect(outcome(await answer(id, 'accept', asAna))).toBe('409 CONFLICT');
    await answer(id, 'cancel', asAna);
    expect(await bells(paulo.id)).toContain(
      'Ana Lima cancelou o pedido de titularidade da Clínica Modelo.',
    );
    expect(await t.mails()).toHaveLength(1);
    expect(outcome(await answer(id, 'accept'))).toBe('409 CONFLICT');
    expect(actions()).toEqual(['ownership.requested', 'ownership.canceled']);
  });

  it('espera 60 s entre pedidos, e no máximo 3 por hora', async () => {
    for (let i = 0; i < 3; i += 1) {
      await ask();
      await answer(await openId(), 'cancel', asAna);
      const again = await ask();
      expect(outcome(again)).toBe('429 RATE_LIMITED');
      advance(MINUTE);
    }
    const { body } = await ask();
    expect(body.error?.message).toContain('3 pedidos na última hora');
    expect(actions().filter((a) => a === 'ownership.requested')).toHaveLength(
      3,
    );
  });

  it.each([
    ['desativar', 'deactivate', {}],
    ['mudar o papel', 'role', { role: 'RECEPTION' }],
  ])('%s quem ia receber cancela o pedido', async (_, action, body) => {
    await ask();
    const team = (await asAna.get('/team')).body as unknown as TeamView;
    expect(
      team.members.map(({ hasOwnershipRequest }) => hasOwnershipRequest),
    ).toEqual([false, true]);
    const res = await asAna.post(
      `/team/members/${pauloMember.id}/${action}`,
      body,
    );
    expect(outcome(res)).toBe('200');
    expect((await view()).request).toBeNull();
    expect(actions()).toEqual(['ownership.requested', 'ownership.canceled']);
    expect(t.prisma.auditLog.rows.at(-1)).toMatchObject({
      details: { toUserId: paulo.id, automatic: true },
    });
  });
});

describe('titularidade: outra pessoa mudou algo no meio', () => {
  /** Muda a equipe depois de a tela ser lida e antes de a mudança valer. */
  const meanwhile = (change: () => void) =>
    jest
      .spyOn(ConfirmationService.prototype, 'confirmPassword')
      .mockImplementationOnce(() => {
        change();
        return Promise.resolve();
      });
  const rowOf = (userId: string) => {
    const row = t.prisma.clinicMember.rows.find((r) => r.userId === userId);
    if (!row) throw new Error('sem vínculo');
    return row;
  };
  afterEach(() => jest.restoreAllMocks());

  it('o escolhido deixou de ser dono: o pedido não sai', async () => {
    meanwhile(() => (rowOf(paulo.id).role = 'RECEPTION'));
    expect(outcome(await ask())).toBe('409 CONFLICT');
    expect(t.prisma.ownershipTransfer.rows).toEqual([]);
  });

  it('quem pede deixou de ser titular: o pedido não sai', async () => {
    meanwhile(() => (rowOf(ana.id).isHolder = false));
    expect(outcome(await ask())).toBe('409 CONFLICT');
    expect(t.prisma.ownershipTransfer.rows).toEqual([]);
  });

  it('já há um pedido aberto: o banco recusa o segundo', async () => {
    const create = jest.spyOn(t.prisma.ownershipTransfer, 'create');
    create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('x', {
        code: 'P2002',
        clientVersion: '7',
      }),
    );
    expect((await ask()).body.error?.message).toBe(
      'Já há um pedido de titularidade aberto.',
    );
    // Outra falha do banco não vira conflito.
    create.mockRejectedValueOnce(new Error('caiu'));
    expect(outcome(await ask())).toMatch(/^500/);
    expect(await bells(paulo.id)).toEqual([]);
  });

  it('cancelado enquanto a pessoa aceitava: nada muda', async () => {
    await ask();
    const id = await openId();
    meanwhile(() => (t.prisma.ownershipTransfer.rows[0].status = 'CANCELED'));
    expect(outcome(await answer(id, 'accept'))).toBe('409 CONFLICT');
    expect(holders()).toEqual([ana.id]);
  });

  it('quem passava já não é dono: o aceite não vale', async () => {
    await ask();
    const id = await openId();
    meanwhile(() => (rowOf(ana.id).isActive = false));
    expect(outcome(await answer(id, 'accept'))).toBe('409 CONFLICT');
    expect(rowOf(paulo.id).isHolder).toBe(false);
  });

  it('uma clínica sem titular é uma falha do sistema', async () => {
    rowOf(ana.id).isHolder = false;
    expect(outcome(await asAna.get('/ownership'))).toMatch(/^500/);
  });
});

describe('2FA exigido pela clínica', () => {
  let fernanda: { id: string; email: string };
  const require = (
    role: string,
    required = true,
    { from = asAna, password = PASSWORD } = {},
  ) => from.post('/team/two-factor-requirement', { role, required, password });
  const pending = async (from: Browser, opening = false) =>
    (await from.get(`/auth/session${opening ? '?opening=1' : ''}`)).body
      .pending;

  beforeEach(() => {
    fernanda = t.person({ email: 'fernanda@exemplo.com' });
    t.join(fernanda.id, clinic.id, 'RECEPTION');
  });

  it('qualquer dono liga com a senha, e quem não tem recebe o aviso', async () => {
    expect(
      outcome(await require('RECEPTION', true, { password: 'errada' })),
    ).toMatch(/INVALID_PASSWORD/);
    const { body } = await require('RECEPTION', true, { from: asPaulo });
    expect((body as unknown as TeamView).twoFactorRequirements).toEqual([
      {
        role: 'RECEPTION',
        since: expect.any(String) as string,
        byName: 'Paulo Andrade',
      },
    ]);
    // De novo, o mesmo: nada muda.
    await require('RECEPTION');
    expect(await bells(fernanda.id)).toEqual([
      'A Clínica Modelo passou a exigir a verificação em duas etapas. Configure em Meu perfil ou na próxima vez que entrar.',
    ]);
    await require('RECEPTION', false);
    await require('RECEPTION', false);
    expect(
      t.prisma.auditLog.rows
        .filter(({ action }) => String(action).startsWith('team.two_factor'))
        .map(({ action, details }) => [action, details]),
    ).toEqual([
      ['team.two_factor_required', { role: 'RECEPTION' }],
      ['team.two_factor_optional', { role: 'RECEPTION' }],
    ]);
  });

  it('quem não é dono não liga', async () => {
    const browser = await enter(fernanda.email);
    expect(outcome(await require('RECEPTION', true, { from: browser }))).toBe(
      '403 FORBIDDEN',
    );
  });

  it('não avisa quem já tem', async () => {
    giveTwoFactor(fernanda.id);
    await require('RECEPTION');
    expect(await bells(fernanda.id)).toEqual([]);
  });

  it('quem está com a tela aberta continua até reabrir a página', async () => {
    const browser = await enter(fernanda.email);
    advance(MINUTE);
    await require('RECEPTION');
    expect(await pending(browser)).toBeNull();
    expect(await pending(browser, true)).toBe('SETUP_TWO_FACTOR');
    expect(outcome(await browser.get('/auth/sessions'))).toBe(
      '403 TWO_FACTOR_SETUP_REQUIRED',
    );
    // Deixou de exigir: a pessoa segue sem configurar.
    await require('RECEPTION', false);
    expect(await pending(browser)).toBeNull();
  });

  it('logo depois do login não pede a senha; ao reabrir, pede', async () => {
    await require('RECEPTION');
    const browser = await enter(fernanda.email);
    const session = (await browser.get('/auth/session')).body;
    expect(session).toMatchObject({
      pending: 'SETUP_TWO_FACTOR',
      setupNeedsPassword: false,
      clinics: [{ twoFactorRequiredSince: new Date().toISOString() }],
    });
    const setup = (body: object = {}) =>
      browser.post('/auth/two-factor/setup', body);
    expect(outcome(await setup())).toBe('200');

    advance(MINUTE);
    const reopened = (await browser.get('/auth/session?opening=1')).body;
    expect(reopened.setupNeedsPassword).toBe(true);
    // Sem a senha não conta como erro: a sessão não cai.
    for (let i = 0; i < 6; i += 1) {
      expect(outcome(await setup())).toMatch(/INVALID_PASSWORD/);
    }
    const { body } = await setup({ password: PASSWORD });
    const secret = String(body.secret).replaceAll(' ', '');
    const enabled = await browser.post('/auth/two-factor/enable', {
      code: totpCodeAt(secret, Date.now()),
    });
    expect(outcome(enabled)).toBe('200');
    expect(await pending(browser)).toBeNull();
  });

  it('enquanto alguma clínica exigir, ninguém desliga o próprio', async () => {
    await require('RECEPTION');
    const secret = giveTwoFactor(fernanda.id);
    const browser = new Browser(t.app, '198.51.100.99');
    const { body } = await browser.login(fernanda.email, PASSWORD);
    await browser.post('/auth/login/code', {
      ticket: body.ticket,
      code: totpCodeAt(secret, Date.now()),
    });
    const disable = () =>
      browser.post('/auth/two-factor/disable', {
        ...{ password: PASSWORD, code: '1' },
      });
    const refused = await disable();
    expect(outcome(refused)).toBe('403 TWO_FACTOR_MANDATORY');
    expect(refused.body.error?.message).toBe(
      'A Clínica Modelo exige a verificação em duas etapas. Enquanto exigir, não dá para desligar.',
    );
    const other = t.clinic('Instituto Aurora');
    t.join(fernanda.id, other.id, 'PROFESSIONAL');
    t.prisma.twoFactorRequirement.put({
      ...{ clinicId: other.id, role: 'PROFESSIONAL', requiredById: ana.id },
    });
    expect((await disable()).body.error?.message).toBe(
      'Clínica Modelo e Instituto Aurora exigem a verificação em duas etapas. Enquanto exigirem, não dá para desligar.',
    );
  });

  it('mudar para um papel exigido não interrompe quem está usando', async () => {
    await require('PROFESSIONAL');
    const browser = await enter(fernanda.email);
    advance(MINUTE);
    const id = t.prisma.clinicMember.rows.at(-1)?.id as string;
    await asAna.post(`/team/members/${id}/role`, { role: 'PROFESSIONAL' });
    expect(await pending(browser)).toBeNull();
    expect(await pending(browser, true)).toBe('SETUP_TWO_FACTOR');
  });
});
