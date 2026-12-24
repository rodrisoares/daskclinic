import { Logger } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { type AuthApp, createAuthApp } from '../../test/auth/auth-app';
import { Browser, outcome } from '../../test/auth/browser';
import { SECURITY_NOTICES, securityEmail } from '../auth/security-emails';
import { renderHtml, renderText } from './email-layout';
import { ConsoleProvider, ResendProvider } from './email-provider';
import { EmailModule } from './email.module';
import { EmailService } from './email.service';

const content = {
  subject: 'Assunto',
  headline: 'Olá, <b>Ana</b>',
  paragraphs: ['Um & dois'],
  button: { label: 'Abrir', url: 'https://x.com/?a=1&b="2"' },
};
const outgoing = {
  to: 'ana@exemplo.com',
  subject: 'Assunto',
  html: '<p>x</p>',
  text: 'x',
  idempotencyKey: 'chave-1',
};
const reply = (ok: boolean, status: number, body: unknown) =>
  jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok,
    status,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  } as never);

let t: AuthApp;
beforeEach(async () => {
  t = await createAuthApp();
});
afterEach(async () => {
  await t.app.close();
  jest.restoreAllMocks();
});

describe('conteúdo', () => {
  it('escapa o que vem de fora, e o texto puro leva o link inteiro', () => {
    const html = renderHtml(content);
    expect(html).toContain('Olá, &lt;b&gt;Ana&lt;/b&gt;');
    expect(html).toContain('href="https://x.com/?a=1&amp;b=&quot;2&quot;"');
    expect(html).not.toContain('<b>Ana');
    expect(renderText(content)).toContain('Abrir:\nhttps://x.com/?a=1&b="2"');
  });

  it.each(SECURITY_NOTICES)('%s diz quando e de onde foi', (notice) => {
    const email = securityEmail(notice, 'ana@exemplo.com', {
      ip: '203.0.113.7',
      network: '203.0.113.7',
      userAgent: '',
      deviceId: '',
    });
    const text = renderText(email.content);
    expect(text).toMatch(/Quando: \d\d\/\d\d\/\d{4}, \d\d:\d\d/);
    expect(text).toContain('Aparelho: desconhecido');
    expect(text).toContain('http://localhost:5173/esqueci-a-senha');
  });
});

describe('ResendProvider', () => {
  const provider = new ResendProvider('re_x', 'DaskClinic <a@b.com>');

  it('envia com a chave que evita repetir', async () => {
    const fetch = reply(true, 200, { id: 'msg-1' });

    await expect(provider.send(outgoing)).resolves.toBe('msg-1');

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init?.headers).toMatchObject({
      Authorization: 'Bearer re_x',
      'Idempotency-Key': 'chave-1',
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      from: 'DaskClinic <a@b.com>',
      to: outgoing.to,
      subject: 'Assunto',
      html: outgoing.html,
      text: 'x',
    });
  });

  it('a recusa vira erro, sem o endereço da pessoa', async () => {
    reply(false, 422, { message: 'ana@exemplo.com inválido' });
    const error = await provider.send(outgoing).catch((err: Error) => err);
    expect(String(error)).toContain('O Resend respondeu 422');
    expect(String(error)).not.toContain('ana@exemplo.com');
  });

  it('sem id na resposta, segue sem ele', async () => {
    reply(true, 200, null);
    await expect(provider.send(outgoing)).resolves.toBeUndefined();
  });
});

it('sem o Resend, o e-mail sai no terminal', async () => {
  const log = jest.spyOn(Logger.prototype, 'log').mockReturnValue();
  await new ConsoleProvider().send(outgoing);
  expect(log).toHaveBeenCalledWith('Para ana@exemplo.com: Assunto\nx');
});

describe('EmailService', () => {
  const send = (to = 'Ana@exemplo.com') =>
    t.app
      .get(EmailService, { strict: false })
      .send({ to, template: 'teste', content });

  it('registra o envio, sem o conteúdo', async () => {
    await expect(send()).resolves.toBe('SENT');
    expect(t.prisma.emailLog.rows).toEqual([
      expect.objectContaining({
        to: 'ana@exemplo.com',
        template: 'teste',
        status: 'SENT',
        provider: 'fake',
        providerMessageId: 'msg-1',
      }),
    ]);
    expect(JSON.stringify(t.prisma.emailLog.rows)).not.toContain('Um & dois');
    expect(t.sent[0].idempotencyKey).toBe(t.prisma.emailLog.rows[0].id);
  });

  it('uma falha fica no registro, e não lança', async () => {
    t.provider.send.mockRejectedValueOnce(new Error('fora do ar'));
    await expect(send()).resolves.toBe('FAILED');
    expect(t.prisma.emailLog.rows[0]).toMatchObject({
      status: 'FAILED',
      error: 'fora do ar',
      sentAt: null,
    });

    // Nem todo provedor lança um Error.
    t.provider.send.mockRejectedValueOnce('sem resposta');
    await expect(send()).resolves.toBe('FAILED');
    expect(t.prisma.emailLog.rows[1]).toMatchObject({ error: 'sem resposta' });
  });

  it.each([
    ['BOUNCE', 'SUPPRESSED'],
    ['MANUAL', 'SUPPRESSED'],
    ['COMPLAINT', 'SENT'],
  ])('endereço bloqueado por %s: %s', async (reason, status) => {
    t.prisma.emailSuppression.put({ email: 'ana@exemplo.com', reason });
    await expect(send()).resolves.toBe(status);
    expect(t.sent).toHaveLength(status === 'SENT' ? 1 : 0);
  });
});

describe('avisos do Resend', () => {
  const key = Buffer.from('segredo-do-aviso');
  const now = () => String(Math.floor(Date.now() / 1000));
  const post = (
    event: object,
    { at = now(), secret = key, headers = {} } = {},
  ) => {
    const payload = JSON.stringify(event);
    const signature = createHmac('sha256', secret)
      .update(`id-1.${at}.${payload}`)
      .digest('base64');
    return new Browser(t.app).send('POST', '/webhooks/resend', event, {
      origin: undefined,
      'svix-id': 'id-1',
      'svix-timestamp': at,
      'svix-signature': `v1,AAAA v1,${signature}`,
      ...headers,
    });
  };
  const event = (type: string, data = {}) => ({
    type,
    created_at: '2026-12-22T12:00:00.000Z',
    data: { email_id: 'msg-1', ...data },
  });
  const log = () => t.prisma.emailLog.rows[0];
  beforeEach(() => {
    process.env.RESEND_WEBHOOK_SECRET = `whsec_${key.toString('base64')}`;
    t.prisma.emailLog.put({
      to: 'ana@exemplo.com',
      providerMessageId: 'msg-1',
      deliveredAt: null,
      bouncedAt: null,
      complainedAt: null,
    });
  });

  it('sem o segredo, a rota não existe', async () => {
    process.env.RESEND_WEBHOOK_SECRET = '';
    expect(outcome(await post(event('email.delivered')))).toBe('404 NOT_FOUND');
  });

  it('recusa assinatura errada, velha ou ausente', async () => {
    const delivered = event('email.delivered');
    const old = String(Math.floor(Date.now() / 1000) - 301);
    for (const options of [
      { secret: Buffer.from('outro') },
      { at: old },
      { at: 'x' },
      { headers: { 'svix-signature': undefined } },
      { headers: { 'svix-signature': 'v2,x' } },
      { headers: { 'svix-id': '' } },
    ]) {
      expect(outcome(await post(delivered, options))).toBe('401 UNAUTHORIZED');
    }
    expect(log().deliveredAt).toBeNull();
  });

  it('grava a entrega só na primeira vez', async () => {
    expect(outcome(await post(event('email.delivered')))).toBe('204');
    await post({
      ...event('email.delivered'),
      created_at: '2026-12-23T12:00:00.000Z',
    });
    expect(log().deliveredAt).toEqual(new Date('2026-12-22T12:00:00.000Z'));
  });

  it('a devolução definitiva bloqueia o endereço; a passageira, não', async () => {
    await post(event('email.bounced', { bounce: { type: 'Transient' } }));
    expect(t.prisma.emailSuppression.rows).toEqual([]);

    await post(event('email.complained'));
    expect(t.prisma.emailSuppression.rows[0].reason).toBe('COMPLAINT');
    await post(
      event('email.bounced', {
        bounce: { type: 'Permanent', subType: 'General', message: 'sumiu' },
      }),
    );
    expect(t.prisma.emailSuppression.rows).toEqual([
      expect.objectContaining({ reason: 'BOUNCE', detail: 'General: sumiu' }),
    ]);
  });

  it('o bloqueio que já existe não muda com uma reclamação', async () => {
    t.prisma.emailSuppression.put({
      email: 'ana@exemplo.com',
      reason: 'MANUAL',
    });
    await post(event('email.complained'));
    await post(event('email.bounced', { bounce: { type: 'Permanent' } }));
    expect(t.prisma.emailSuppression.rows.map(({ reason }) => reason)).toEqual([
      'MANUAL',
    ]);
  });

  it('sem data nem detalhes, usa a hora de agora', async () => {
    const start = Date.now();
    await post({
      type: 'email.bounced',
      data: { email_id: 'msg-1', bounce: { type: 'Permanent' } },
    });
    expect((log().bouncedAt as Date).getTime()).toBeGreaterThanOrEqual(start);
    expect(t.prisma.emailSuppression.rows[0].detail).toBeNull();
  });

  it('ignora o que não conhece', async () => {
    for (const body of [
      event('email.opened'),
      event('toString'),
      event('email.delivered', { email_id: 'outra' }),
      event('email.delivered', { email_id: 1 }),
    ]) {
      expect(outcome(await post(body))).toBe('204');
    }
    expect(log().deliveredAt).toBeNull();
  });
});

it('sem a chave do Resend, os e-mails só aparecem no terminal', () => {
  const [{ useFactory }] = Reflect.getMetadata('providers', EmailModule) as [
    { useFactory: () => { name: string } },
  ];
  const { RESEND_API_KEY: original } = process.env;
  delete process.env.RESEND_API_KEY;
  expect(useFactory()).toBeInstanceOf(ConsoleProvider);
  process.env.RESEND_API_KEY = 're_teste';
  expect(useFactory()).toBeInstanceOf(ResendProvider);
  delete process.env.RESEND_API_KEY;
  if (original) process.env.RESEND_API_KEY = original;
});
