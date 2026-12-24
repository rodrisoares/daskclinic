import type { Prisma } from '@prisma/client';
import { AuditService } from './audit.service';
import {
  advance,
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { Browser, CHROME, outcome } from '../../test/auth/browser';
import { totpCodeAt } from '../auth/two-factor/totp';

let t: AuthApp;
let browser: Browser;
beforeEach(async () => {
  freezeClock();
  t = await createAuthApp();
  browser = new Browser(t.app);
});
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
});

const WRONG = 'Senha-errada9';
const times = async (n: number, run: () => Promise<unknown>) => {
  for (let i = 0; i < n; i += 1) await run();
};

/** Uma pessoa com duas clínicas. */
function twoClinics() {
  const user = t.person();
  const clinics = ['Modelo', 'Jardins'].map((name) => t.clinic(name));
  for (const { id } of clinics) t.join(user.id, id);
  return { user, clinics };
}

/** "clínica: ação" de cada registro, na ordem. */
const clinicLog = async () => {
  await t.settle();
  return t.prisma.auditLog.rows.map(
    ({ clinicId, action }) =>
      `${String(t.prisma.clinic.rows.find(({ id }) => id === clinicId)?.name)}: ${String(action)}`,
  );
};
const platformLog = async () => {
  await t.settle();
  return t.prisma.platformAuditLog.rows.map(({ action }) => action);
};

/** Liga o 2FA de quem está logado e deixa o log vazio. */
async function turnOnTwoFactor() {
  const setup = await browser.post('/auth/two-factor/setup', {
    password: PASSWORD,
  });
  const secret = String(setup.body.secret).replaceAll(' ', '');
  const { body } = await browser.post('/auth/two-factor/enable', {
    code: totpCodeAt(secret, Date.now()),
  });
  advance(30_000);
  const code = () => totpCodeAt(secret, Date.now());
  return { code, recoveryCodes: body.recoveryCodes as string[] };
}
const forget = () => {
  t.prisma.auditLog.rows.length = 0;
  t.prisma.platformAuditLog.rows.length = 0;
};

describe('entradas', () => {
  it('com uma clínica, a entrada traz quem, como, de onde e os erros', async () => {
    const user = t.owner();
    await times(2, () => browser.login(user.email, WRONG));
    await browser.login(user.email, PASSWORD);

    expect(t.prisma.auditLog.rows).toEqual([
      expect.objectContaining({
        clinicId: t.prisma.clinic.rows[0].id,
        action: 'access.signed_in',
        category: 'access',
        actorKind: 'USER',
        actorUserId: user.id,
        details: { method: 'PASSWORD', passwordFailures: 2, codeFailures: 0 },
        ip: '203.0.113.7',
        userAgent: CHROME,
      }),
    ]);
    expect(await platformLog()).toEqual([]);
  });

  it('guarda o IPv6 inteiro, e os erros da mesma rede contam juntos', async () => {
    const { email } = t.owner();
    const from = (n: number) => new Browser(t.app, `2001:db8:1:2::${n}`);
    await from(1).login(email, WRONG);
    await from(2).login(email, PASSWORD);

    expect(t.prisma.auditLog.rows[0]).toMatchObject({
      ip: '2001:db8:1:2::2',
      details: { passwordFailures: 1 },
    });
    expect(t.prisma.session.rows[0].ip).toBe('2001:db8:1:2::2');
  });

  it('com várias, cada clínica só registra quando a pessoa a abre', async () => {
    const { user, clinics } = twoClinics();
    await browser.login(user.email, WRONG);
    await browser.login(user.email, PASSWORD);
    expect(await clinicLog()).toEqual([]);

    const open = (n: number) =>
      browser.post('/auth/clinic', { clinicId: clinics[n].id });
    await open(0);
    await open(0);
    await open(1);
    await browser.post('/auth/logout');

    expect(await clinicLog()).toEqual([
      'Modelo: access.signed_in',
      'Jardins: access.signed_in',
    ]);
    // A segunda clínica não recebe os erros de antes da primeira.
    expect(t.prisma.auditLog.rows.map(({ details }) => details)).toEqual([
      { method: 'PASSWORD', passwordFailures: 1, codeFailures: 0 },
      { method: 'PASSWORD' },
    ]);
  });

  it('a equipe da plataforma fica só na auditoria da plataforma', async () => {
    const { id, email } = t.person({ platformRole: 'SUPER_ADMIN' });
    await browser.login(email, PASSWORD);

    expect(await clinicLog()).toEqual([]);
    expect(t.prisma.platformAuditLog.rows).toEqual([
      expect.objectContaining({
        action: 'access.signed_in',
        actorUserId: id,
      }),
    ]);
  });

  it('com o 2FA, conta as senhas e os códigos errados', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    const { code, recoveryCodes } = await turnOnTwoFactor();
    forget();

    await browser.login(email, WRONG);
    const enter = async (codes: string[]) => {
      const { ticket } = (await browser.login(email, PASSWORD)).body;
      for (const one of codes) {
        await browser.post('/auth/login/code', { ticket, code: one });
      }
    };
    await enter(['000000', code()]);
    await enter([recoveryCodes[0]]);

    expect(
      t.prisma.auditLog.rows.map(({ action, details }) => [action, details]),
    ).toEqual([
      [
        'access.signed_in',
        { method: 'APP_CODE', passwordFailures: 1, codeFailures: 1 },
      ],
      ['account.recovery_code_used', undefined],
      [
        'access.signed_in',
        { method: 'RECOVERY_CODE', passwordFailures: 0, codeFailures: 0 },
      ],
    ]);
  });
});

describe('bloqueios', () => {
  it('a 5ª senha errada vira um registro do sistema em cada clínica', async () => {
    const { user } = twoClinics();
    await times(4, () => browser.login(user.email, WRONG));
    expect(await clinicLog()).toEqual([]);
    await times(3, () => browser.login(user.email, WRONG));

    expect(await clinicLog()).toEqual([
      'Modelo: access.password_locked',
      'Jardins: access.password_locked',
    ]);
    expect(t.prisma.auditLog.rows[0]).toMatchObject({
      actorKind: 'SYSTEM',
      actorUserId: null,
      entityType: 'User',
      entityId: user.id,
      ip: '203.0.113.7',
    });
  });

  it('um e-mail sem conta não registra nada', async () => {
    await times(6, () => browser.login('ninguem@exemplo.com', WRONG));
    expect(await clinicLog()).toEqual([]);
    expect(await platformLog()).toEqual([]);
  });

  it('o 10º código errado vira um registro', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    await turnOnTwoFactor();
    forget();
    for (let round = 0; round < 3; round += 1) {
      const { ticket } = (await browser.login(email, PASSWORD)).body;
      await times(5, () =>
        browser.post('/auth/login/code', { ticket, code: '000000' }),
      );
    }
    expect((await clinicLog()).map((line) => line.split(': ')[1])).toEqual([
      'access.code_locked',
    ]);
  });
});

describe('conta', () => {
  it('trocar a senha aparece em todas as clínicas', async () => {
    const { user } = twoClinics();
    await browser.login(user.email, PASSWORD);
    await browser.post('/auth/clinic', {
      clinicId: t.prisma.clinic.rows[0].id,
    });
    forget();
    await browser.post('/auth/password/change', {
      currentPassword: PASSWORD,
      newPassword: 'Outra-senha2',
    });
    expect(await clinicLog()).toEqual([
      'Modelo: account.password_changed',
      'Jardins: account.password_changed',
    ]);
    expect(t.prisma.auditLog.rows[0].details).toEqual({ temporary: false });
  });

  it('redefinir pelo link aparece, e o pedido do link não', async () => {
    const { user } = twoClinics();
    await browser.post('/auth/password/forgot', { email: user.email });
    await t.settle();
    expect(await clinicLog()).toEqual([]);
    const token = /#token=([\w-]+)/.exec(t.sent[0].text)?.[1];
    await browser.post('/auth/password/reset', {
      token,
      newPassword: 'Outra-senha2',
    });
    expect(await clinicLog()).toEqual([
      'Modelo: account.password_reset',
      'Jardins: account.password_reset',
    ]);
  });

  it('ligar, renovar os códigos e desligar o 2FA', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    forget();
    const { code } = await turnOnTwoFactor();
    await browser.post('/auth/two-factor/recovery-codes', {
      password: PASSWORD,
      code: code(),
    });
    advance(30_000);
    await browser.post('/auth/two-factor/disable', {
      password: PASSWORD,
      code: code(),
    });

    expect((await clinicLog()).map((line) => line.split(': ')[1])).toEqual([
      'account.two_factor_enabled',
      'account.recovery_codes_renewed',
      'account.two_factor_disabled',
    ]);
  });
});

describe('fim das sessões', () => {
  it('encerrar outros aparelhos registra, e sair não', async () => {
    const { email } = t.owner();
    const [a, b, c] = [1, 2, 3].map(
      (n) => new Browser(t.app, `198.51.100.${n}`),
    );
    for (const one of [a, b, c]) await one.login(email, PASSWORD);
    forget();
    const [first, second] = t.prisma.session.rows;

    await a.del(`/auth/sessions/${String(second.id)}`);
    await a.del('/auth/sessions');
    await a.del('/auth/sessions');
    expect(outcome(await a.del(`/auth/sessions/${String(first.id)}`))).toBe(
      '204',
    );

    expect(
      t.prisma.auditLog.rows.map(({ action, details }) => [action, details]),
    ).toEqual([
      ['access.sessions_ended', { sessions: 1 }],
      ['access.sessions_ended', { sessions: 1 }],
    ]);
  });

  it('5 confirmações erradas são um registro do sistema', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    forget();
    await times(6, () =>
      browser.post('/auth/password/change', {
        currentPassword: WRONG,
        newPassword: 'Outra-senha2',
      }),
    );
    expect(t.prisma.auditLog.rows).toEqual([
      expect.objectContaining({
        action: 'access.confirmation_failed',
        actorKind: 'SYSTEM',
      }),
    ]);
  });

  it('um token de renovação copiado é um registro do sistema', async () => {
    const { email } = t.owner();
    await browser.login(email, PASSWORD);
    const thief = new Browser(t.app, '198.51.100.2');
    thief.jar.set('dc_refresh', browser.jar.get('dc_refresh') ?? '');
    forget();
    await browser.post('/auth/refresh');
    advance(31_000);
    await thief.post('/auth/refresh');

    expect(t.prisma.auditLog.rows).toEqual([
      expect.objectContaining({
        action: 'access.token_reused',
        actorKind: 'SYSTEM',
        ip: '198.51.100.2',
      }),
    ]);
  });
});

it('fora de um pedido, o contexto volta vazio depois do registro', async () => {
  const seen: unknown[][] = [];
  const tx = {
    $queryRaw: (_sql: unknown, ...values: unknown[]) => seen.push(values),
  } as unknown as Prisma.TransactionClient;
  await new AuditService().record(
    tx,
    { clinicIds: [], platform: false },
    {
      action: 'clinic.created',
      actorId: null,
      client: { ip: '', userAgent: '' },
    },
  );
  expect(seen).toEqual([['', '']]);
});
