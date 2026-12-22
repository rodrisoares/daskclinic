import { Prisma } from '@prisma/client';
import {
  type AuthApp,
  advance,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../../test/auth/auth-app';
import { Browser, outcome } from '../../../test/auth/browser';

type UpdateMany = AuthApp['prisma']['user']['updateMany'];

let t: AuthApp;
let browser: Browser;
beforeEach(async () => {
  freezeClock();
  t = await createAuthApp();
  browser = new Browser(t.app);
  await browser.login(t.owner().email, PASSWORD);
  await browser.post('/account/email-change', {
    newEmail: 'nova@exemplo.com',
    password: PASSWORD,
  });
  await t.settle();
});
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
});

const code = () => /^\d{6}$/m.exec(t.sent.at(-1)?.text ?? '')?.[0];
const confirm = () =>
  browser.post('/account/email-change/confirm', { code: code() });

/** Outra aba cancela a troca logo antes da gravação que leva este campo. */
function cancelBefore(field: string) {
  const table = t.prisma.emailChangeRequest;
  const updateMany: UpdateMany = table.updateMany;
  table.updateMany = async (args) => {
    if (field in args.data) table.rows[0].canceledAt = new Date();
    return updateMany(args);
  };
}

/** O que outra aba ou outra conta muda no meio do pedido. */
describe('troca de e-mail mudada no meio', () => {
  it('cancelada antes do reenvio, nenhum código sai', async () => {
    advance(60_000);
    cancelBefore('sendCount');
    const res = await browser.post('/account/email-change/resend');
    expect(outcome(res)).toBe('409 EMAIL_CHANGE_MISSING');
    expect(await t.mails()).toHaveLength(1);
  });

  it('cancelada depois do código certo, o e-mail não muda', async () => {
    const { email } = t.prisma.user.rows[0];
    cancelBefore('confirmedAt');
    expect(outcome(await confirm())).toBe('409 EMAIL_CHANGE_MISSING');
    expect(t.prisma.user.rows[0].email).toBe(email);
  });

  it.each([
    [
      'o e-mail virou de outra conta',
      new Prisma.PrismaClientKnownRequestError('único', {
        code: 'P2002',
        clientVersion: '7',
      }),
      '409 ALREADY_EXISTS',
    ],
    [
      'outra falha do banco',
      new Prisma.PrismaClientKnownRequestError('limite', {
        code: 'P2024',
        clientVersion: '7',
      }),
      '500 INTERNAL_ERROR',
    ],
    ['uma falha qualquer', new Error('x'), '500 INTERNAL_ERROR'],
  ])('%s', async (_name, failure, expected) => {
    const updateMany: UpdateMany = t.prisma.user.updateMany;
    t.prisma.user.updateMany = (args) =>
      'email' in args.data ? Promise.reject(failure) : updateMany(args);
    expect(outcome(await confirm())).toBe(expected);
    expect(await t.mails()).toHaveLength(1);
  });

  it('com a API reiniciada, o limite começa do zero e a troca continua', async () => {
    advance(61 * 60_000);
    await browser.post('/auth/refresh');
    const { body } = await browser.get('/account/email-change');
    expect(body.pending).toMatchObject({ sendsLeft: 3, resendInSeconds: 0 });
  });

  it('o link "não fui eu" gasto em outra aba não desfaz de novo', async () => {
    await confirm();
    await t.settle();
    const token = /#token=([\w-]+)/.exec(t.sent.at(-1)?.text ?? '')?.[1];
    const table = t.prisma.emailChangeRequest;
    const updateMany: UpdateMany = table.updateMany;
    table.updateMany = (args) => {
      if ('undoneAt' in args.data) table.rows[0].notMeTokenHash = null;
      return updateMany(args);
    };
    const res = await browser.post('/auth/password/not-me', { token });
    expect(outcome(res)).toBe('400 NOT_ME_LINK_INVALID');
    expect(t.prisma.user.rows[0].email).toBe('nova@exemplo.com');
  });
});
