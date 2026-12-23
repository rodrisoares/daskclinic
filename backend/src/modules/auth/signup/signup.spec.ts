import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  advance,
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../../test/auth/auth-app';
import { Browser, outcome } from '../../../test/auth/browser';
import { TurnstileService } from '../turnstile.service';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const EMAIL = 'julia@exemplo.com';
const KINDS = [
  'TERMS_OF_USE',
  'PRIVACY_POLICY',
  'DATA_PROCESSING_AGREEMENT',
] as const;

let t: AuthApp;
let browser: Browser;
let versionIds: string[];

const addVersion = (kind: string, version: number, effectiveAt: Date) => {
  const id = randomUUID();
  t.prisma.legalDocumentVersion.put({ id, kind, version, effectiveAt });
  return id;
};

async function setUp(env: Record<string, string> = {}) {
  t = await createAuthApp(env);
  browser = new Browser(t.app);
  versionIds = KINDS.map((kind) => addVersion(kind, 1, new Date(0)));
  t.prisma.priceTable.put({
    id: 'precos-1',
    baseMonthlyCents: 7990,
    seatMonthlyCents: 2290,
    semiannualDiscountPct: 10,
    annualDiscountPct: 25,
    validFrom: new Date(0),
  });
}
beforeEach(async () => {
  freezeClock();
  await setUp();
});
afterEach(async () => {
  jest.restoreAllMocks();
  await t.app.close();
  jest.useRealTimers();
});

const form = (extra: object = {}) => ({
  name: ' Júlia  Prado ',
  email: ' Julia@Exemplo.com ',
  password: PASSWORD,
  clinicName: 'Clínica da Júlia',
  seats: 3,
  acceptedVersionIds: versionIds,
  ...extra,
});
const start = (extra: object = {}, from = browser) =>
  from.post('/auth/signup', form(extra));
const ticketOf = async (extra: object = {}, from = browser) =>
  (await start(extra, from)).body.ticket as string;
const confirm = (ticket: string, code: string, from = browser) =>
  from.post('/auth/signup/confirm', { ticket, code });
const resend = (ticket: string) =>
  browser.post('/auth/signup/resend', { ticket });
const status = (ticket: string) =>
  browser.post('/auth/signup/status', { ticket });
const confirmLink = (token: string, password = PASSWORD, from = browser) =>
  from.post('/auth/signup/link', { token, password });

const lastText = async () => {
  await t.settle();
  return t.sent.at(-1)?.text ?? '';
};
const lastCode = async () => /^\d{6}$/m.exec(await lastText())?.[0] ?? '';
const lastToken = async () =>
  /confirmar-email#token=(\S+)/.exec(await lastText())?.[1] ?? '';
const wrong = (right: string) => (right === '111111' ? '222222' : '111111');

describe('começar', () => {
  it('traz os preços e as versões em vigor, sem as que ainda não valem', async () => {
    const newTerms = addVersion('TERMS_OF_USE', 2, new Date(Date.now() - 1));
    addVersion('TERMS_OF_USE', 3, new Date(Date.now() + HOUR));
    t.prisma.priceTable.put({
      id: 'precos-2',
      baseMonthlyCents: 9990,
      validFrom: new Date(Date.now() + HOUR),
    });
    const { body } = await browser.get('/auth/signup');
    expect(body).toMatchObject({
      prices: { id: 'precos-1', baseMonthlyCents: 7990 },
      legalVersionIds: [newTerms, versionIds[1], versionIds[2]],
      captchaRequired: false,
    });
  });

  it.each(['priceTable', 'legalDocumentVersion'] as const)(
    'sem %s, avisa que o cadastro não está disponível',
    async (table) => {
      t.prisma[table].rows.length = 0;
      expect(outcome(await browser.get('/auth/signup'))).toBe(
        '503 SERVICE_UNAVAILABLE',
      );
    },
  );

  it('manda o código e não cria nada', async () => {
    const res = await start();
    expect(res.body).toEqual({
      ticket: expect.any(String) as string,
      email: EMAIL,
      attemptsLeft: 5,
      resendInSeconds: 60,
      sendsLeft: 3,
    });
    expect(await t.mails()).toEqual([
      `${EMAIL}: Confirme o seu e-mail na DaskClinic`,
    ]);
    const code = await lastCode();
    const saved = JSON.stringify(t.prisma.pendingSignup.rows);
    for (const secret of [code, await lastToken(), PASSWORD]) {
      expect(secret).not.toBe('');
      expect(saved).not.toContain(secret);
    }
    expect(t.sent[0].subject).not.toContain(code);
    expect(t.prisma.user.rows).toEqual([]);
    expect(t.prisma.clinic.rows).toEqual([]);
    expect(outcome(await browser.login(EMAIL, PASSWORD))).toBe(
      '401 INVALID_CREDENTIALS',
    );
  });

  it.each([
    [{ name: ' ' }, 'name'],
    [{ email: 'sem-arroba' }, 'email'],
    [{ password: 'fraca' }, 'password'],
    [{ clinicName: '' }, 'clinicName'],
    [{ seats: 0 }, 'seats'],
    [{ seats: 1000 }, 'seats'],
    [{ seats: 1.5 }, 'seats'],
  ])('recusa %j', async (extra, field) => {
    const res = await start(extra);
    expect(outcome(res)).toBe('400 VALIDATION_ERROR');
    expect(Object.keys(res.body.error?.details.fields as object)).toEqual([
      field,
    ]);
  });

  it('recusa o e-mail temporário e o aceite de uma versão antiga ou que falta', async () => {
    expect(outcome(await start({ email: 'a@mailinator.com' }))).toBe(
      '400 EMAIL_DISPOSABLE',
    );
    for (const acceptedVersionIds of [
      [],
      versionIds.slice(1),
      [versionIds[0], versionIds[0], versionIds[1]],
      [...versionIds, randomUUID()],
    ]) {
      const res = await start({ acceptedVersionIds });
      expect(outcome(res)).toContain('LEGAL_VERSION_OUTDATED');
    }
    expect(t.prisma.pendingSignup.rows).toEqual([]);
  });

  it.each([
    { name: 12 },
    { name: '   ' },
    { clinicName: ['Clínica'] },
    { seats: 0 },
    { seats: 1000 },
    { seats: '3' },
    { password: 'fraca' },
    { email: 'sem-arroba' },
  ])('recusa %j', async (extra) => {
    expect(outcome(await start(extra))).toBe('400 VALIDATION_ERROR');
    expect(t.prisma.pendingSignup.rows).toEqual([]);
  });

  it('apaga os cadastros vencidos', async () => {
    await start();
    advance(24 * HOUR);
    await start({ email: 'outra@exemplo.com' });
    expect(t.prisma.pendingSignup.rows.map(({ email }) => email)).toEqual([
      'outra@exemplo.com',
    ]);
  });
});

describe('um e-mail que já tem conta', () => {
  it('recebe um aviso, e a tela responde igual em tudo', async () => {
    const owner = t.owner({ email: EMAIL });
    const taken = await start();
    const fresh = await start({ email: 'nova@exemplo.com' });
    const same = ({ body }: typeof taken) => ({
      ...body,
      ticket: '',
      email: '',
    });
    expect(taken.status).toBe(fresh.status);
    expect(same(taken)).toEqual(same(fresh));
    await t.settle();
    const [notice] = t.sent;
    expect(notice).toMatchObject({
      to: EMAIL,
      subject: 'Você já tem uma conta na DaskClinic',
    });
    expect(notice.text).toContain('Em 22/12, às 09:00');
    expect(notice.text).toContain('/entrar');
    expect(notice.text).toContain('/esqueci-a-senha');
    expect(notice.text).not.toMatch(/token=|^\d{6}$/m);

    // Nem o código certo, se alguém o adivinhasse, abre a conta.
    const ticket = taken.body.ticket as string;
    const other = fresh.body.ticket as string;
    for (const left of [4, 3, 2, 1, 0]) {
      const res = await confirm(ticket, '123456');
      expect(res.body.error).toMatchObject({
        code: 'EMAIL_CODE_INVALID',
        details: { attemptsLeft: left },
      });
    }
    expect(outcome(await confirm(ticket, '123456'))).toBe(
      '400 EMAIL_CODE_EXPIRED',
    );
    expect(outcome(await status(other))).toBe('200');
    expect(t.prisma.user.rows.map(({ id }) => id)).toEqual([owner.id]);
  });

  it('vale também para o e-mail guardado por uma troca recente', async () => {
    t.prisma.emailChangeRequest.put({
      userId: randomUUID(),
      previousEmail: EMAIL,
      notMeExpiresAt: new Date(Date.now() + HOUR),
    });
    await start();
    expect(await t.mails()).toEqual([
      `${EMAIL}: Você já tem uma conta na DaskClinic`,
    ]);
  });

  it('se a conta nasceu depois do cadastro, o código não cria outra', async () => {
    const ticket = await ticketOf();
    const code = await lastCode();
    t.owner({ email: EMAIL });
    expect(outcome(await confirm(ticket, code))).toBe('409 SIGNUP_MISSING');
    expect(t.prisma.clinic.rows).toHaveLength(1);
  });
});

describe('confirmar', () => {
  it('pelo código, cria tudo de uma vez e entra', async () => {
    t.clinic('clinica da julia');
    const ticket = await ticketOf();
    const code = await lastCode();
    advance(10 * MINUTE);
    const phone = new Browser(t.app, '198.51.100.9');
    const res = await confirm(
      ticket,
      `${code.slice(0, 3)} ${code.slice(3)}`,
      phone,
    );
    expect(outcome(res)).toBe('200');
    expect(res.body).toMatchObject({
      trialEndsAt: '2026-12-30T02:59:59.999Z',
      session: {
        pending: null,
        user: { name: 'Júlia Prado', email: EMAIL },
        clinics: [
          {
            name: 'Clínica da Júlia',
            slug: 'clinica-da-julia-2',
            role: 'OWNER',
            isHolder: true,
          },
        ],
      },
    });
    expect(res.body.session?.clinics[0].alsoAttends).toBeFalsy();
    expect(outcome(await phone.get('/auth/session'))).toBe('200');

    const { prisma } = t;
    const clinicId = res.body.session?.activeClinicId;
    expect(prisma.pendingSignup.rows).toEqual([]);
    expect(prisma.user.rows[0].emailVerifiedAt).toEqual(new Date());
    expect(prisma.subscription.rows).toMatchObject([
      {
        clinicId,
        status: 'TRIAL',
        seats: 3,
        priceTableId: 'precos-1',
        trialStartedAt: new Date(),
      },
    ]);
    // O aceite tem a hora e o endereço do cadastro.
    expect(prisma.legalAcceptance.rows).toHaveLength(3);
    for (const row of prisma.legalAcceptance.rows) {
      expect(row).toMatchObject({
        clinicId,
        ip: browser.ip,
        acceptedAt: new Date(Date.now() - 10 * MINUTE),
      });
    }
    expect(prisma.auditLog.rows.map(({ action }) => action)).toEqual([
      'clinic.created',
      'legal.accepted',
      'legal.accepted',
      'legal.accepted',
      'access.signed_in',
    ]);
    expect(prisma.platformAuditLog.rows).toMatchObject([
      {
        action: 'clinic.created',
        clinicId,
        details: { seats: 3, trialEndsAt: '2026-12-30T02:59:59.999Z' },
      },
    ]);
    // Depois, a senha do cadastro entra.
    const later = new Browser(t.app, '192.0.2.8');
    expect(outcome(await later.login(EMAIL, PASSWORD))).toBe('200');
  });

  it('o código vale 15 minutos e 5 tentativas, e o link continua valendo', async () => {
    const ticket = await ticketOf();
    const code = await lastCode();
    const token = await lastToken();
    for (const left of [4, 3, 2, 1, 0]) {
      const res = await confirm(ticket, wrong(code));
      expect(res.body.error?.details).toEqual({ attemptsLeft: left });
    }
    expect(outcome(await confirm(ticket, code))).toBe('400 EMAIL_CODE_EXPIRED');
    expect((await status(ticket)).body.attemptsLeft).toBe(0);

    advance(MINUTE);
    expect((await resend(ticket)).body).toMatchObject({
      attemptsLeft: 5,
      sendsLeft: 2,
    });
    const second = await lastCode();
    advance(15 * MINUTE);
    expect(outcome(await confirm(ticket, second))).toBe(
      '400 EMAIL_CODE_EXPIRED',
    );
    expect((await status(ticket)).body.attemptsLeft).toBe(0);
    expect(outcome(await confirmLink(token))).toBe('409 SIGNUP_MISSING');
    expect(outcome(await confirmLink(await lastToken()))).toBe('200');
  });

  it('pelo link, só com a senha do cadastro, por 24 horas e uma vez', async () => {
    await start();
    const token = await lastToken();
    const phone = new Browser(t.app, '198.51.100.9');
    const preview = () => phone.post('/auth/signup/link/preview', { token });
    expect((await preview()).body).toEqual({
      email: EMAIL,
      clinicName: 'Clínica da Júlia',
    });
    advance(24 * HOUR - 1);
    expect(outcome(await confirmLink(token, 'Outra-senha1', phone))).toContain(
      'INVALID_PASSWORD',
    );
    expect(t.prisma.user.rows).toEqual([]);
    expect(outcome(await confirmLink(token, PASSWORD, phone))).toBe('200');
    expect(outcome(await preview())).toBe('409 SIGNUP_MISSING');
    expect(outcome(await confirmLink(token, PASSWORD, phone))).toBe(
      '409 SIGNUP_MISSING',
    );

    await start({ email: 'outra@exemplo.com' });
    const late = await lastToken();
    advance(24 * HOUR);
    expect(outcome(await confirmLink(late))).toBe('409 SIGNUP_MISSING');
  });

  it('com dois cadastros do mesmo e-mail, vale o primeiro confirmado', async () => {
    const first = await ticketOf({ clinicName: 'Primeira' });
    const code = await lastCode();
    const second = await ticketOf({ clinicName: 'Segunda' });
    expect(outcome(await confirm(first, code))).toBe('200');
    expect(outcome(await status(second))).toBe('409 SIGNUP_MISSING');
    expect(t.prisma.clinic.rows.map(({ name }) => name)).toEqual(['Primeira']);
  });

  it('se o endereço foi usado neste instante, tenta o seguinte', async () => {
    const ticket = await ticketOf();
    const code = await lastCode();
    const spy = jest
      .spyOn(t.prisma, '$transaction')
      .mockImplementationOnce(() => {
        t.clinic('clinica da julia');
        return Promise.reject(
          new Prisma.PrismaClientKnownRequestError('repetido', {
            code: 'P2002',
            clientVersion: '7',
          }),
        );
      });
    const res = await confirm(ticket, code);
    expect(spy).toHaveBeenCalled();
    expect(res.body.session?.clinics[0].slug).toBe('clinica-da-julia-2');
  });

  it('confirmado em outra aba no mesmo instante, não cria uma segunda clínica', async () => {
    const ticket = await ticketOf();
    const code = await lastCode();
    jest
      .spyOn(t.prisma.pendingSignup, 'deleteMany')
      .mockResolvedValueOnce({ count: 0 });
    expect(outcome(await confirm(ticket, code))).toBe('409 SIGNUP_MISSING');
    expect(t.prisma.clinic.rows).toEqual([]);

    advance(MINUTE);
    jest
      .spyOn(t.prisma.pendingSignup, 'updateMany')
      .mockResolvedValueOnce({ count: 0 });
    const sent = t.sent.length;
    expect(outcome(await resend(ticket))).toBe('409 SIGNUP_MISSING');
    await t.settle();
    expect(t.sent).toHaveLength(sent);
  });

  it('sem o IP e o navegador do cadastro, o aceite fica com os dois vazios', async () => {
    const ticket = await ticketOf();
    Object.assign(t.prisma.pendingSignup.rows[0], {
      ip: null,
      userAgent: null,
    });
    expect(outcome(await confirm(ticket, await lastCode()))).toBe('200');
    expect(t.prisma.legalAcceptance.rows).toHaveLength(3);
    expect(t.prisma.legalAcceptance.rows[0]).toMatchObject({
      ip: '',
      userAgent: '',
    });
  });

  it('se o banco falha, nada fica aberto', async () => {
    const ticket = await ticketOf();
    const code = await lastCode();
    jest
      .spyOn(t.prisma, '$transaction')
      .mockRejectedValueOnce(new Error('caiu'));
    expect((await confirm(ticket, code)).status).toBe(500);
    expect(browser.jar.size).toBeLessThanOrEqual(1);
    expect(outcome(await confirm(ticket, code))).toBe('200');
  });
});

describe('os limites', () => {
  it('um código por minuto e 3 reenvios por hora, somando os cadastros do e-mail', async () => {
    const ticket = await ticketOf();
    const early = await resend(ticket);
    expect(early.body.error).toMatchObject({
      code: 'RATE_LIMITED',
      message: 'Espere um pouco para pedir outro código.',
      details: { retryInSeconds: 60 },
    });
    for (let i = 0; i < 2; i += 1) {
      advance(MINUTE);
      expect(outcome(await resend(ticket))).toBe('200');
    }
    advance(MINUTE);
    // Refazer o cadastro gasta o último.
    const again = await start();
    expect(again.body).toMatchObject({ sendsLeft: 0 });
    advance(MINUTE);
    const full = await resend(ticket);
    expect(full.body.error?.details).toEqual({ retryInSeconds: 56 * 60 });
    const blocked = await start({ email: EMAIL });
    expect(blocked.body.error).toMatchObject({
      code: 'SIGNUP_EMAIL_LIMITED',
      message: 'Este e-mail já recebeu vários códigos na última hora.',
      details: { retryInSeconds: 56 * 60 },
    });
    expect(outcome(await start({ email: 'outra@exemplo.com' }))).toBe('200');
    advance(56 * MINUTE);
    expect(outcome(await start())).toBe('200');
  });

  it('a partir do 3º cadastro da rede, pede a verificação de robô', async () => {
    const turnstile = t.app.get(TurnstileService);
    jest.spyOn(turnstile, 'enabled', 'get').mockReturnValue(true);
    const verify = jest
      .spyOn(turnstile, 'verify')
      .mockImplementation((token) => Promise.resolve(token === 'bom'));
    const required = async () =>
      (await browser.get('/auth/signup')).body.captchaRequired;
    await start({ email: 'a@exemplo.com' });
    expect(await required()).toBe(false);
    await start({ email: 'b@exemplo.com' });
    expect(verify).not.toHaveBeenCalled();
    expect(await required()).toBe(true);

    const third = { email: 'c@exemplo.com' };
    expect(outcome(await start(third))).toContain('CAPTCHA_REQUIRED');
    expect(outcome(await start({ ...third, captchaToken: 'ruim' }))).toContain(
      'CAPTCHA_REQUIRED',
    );
    expect(outcome(await start({ ...third, captchaToken: 'bom' }))).toBe('200');
    const elsewhere = new Browser(t.app, '198.51.100.9');
    expect(outcome(await start({ email: 'd@exemplo.com' }, elsewhere))).toBe(
      '200',
    );
    advance(HOUR);
    expect(await required()).toBe(false);
  });
});
