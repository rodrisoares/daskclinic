import type { PrismaService } from '../../../prisma/prisma.service';
import { sealSecret } from '../../../common/crypto/secret-box';
import { TEST_AUTH_ENV } from '../../../test/api/test-api';
import type { AuditService } from '../../audit/audit.service';
import type { AuthSession } from '../auth-types';
import type { ConfirmationService } from '../confirmation.service';
import type { PasswordHasher } from '../password-hasher';
import type { SecurityNotifier } from '../security-notifier';
import { generateTotpSecret, totpCodeAt } from './totp';
import { TwoFactorService } from './two-factor.service';

const USER = '00000001-0000-4000-8000-000000000000';
const proof = { password: 'x', code: '1' };
const client = {
  ip: '203.0.113.7',
  network: '203.0.113.7',
  userAgent: '',
  deviceId: 'x',
};

/** O que outra aba muda entre a leitura e a gravação. */
describe('2FA mudado em outra aba no meio do pedido', () => {
  const secret = generateTotpSecret();
  const notify = jest.fn();
  const recordAccount = jest.fn();
  const row = { userId: USER, enabledAt: null as Date | null };
  let service: TwoFactorService;

  beforeEach(() => {
    Object.assign(process.env, TEST_AUTH_ENV);
    notify.mockReset();
    recordAccount.mockReset();
    const secretEncrypted = sealSecret(
      secret,
      Buffer.alloc(32, 7),
      `two-factor:${USER}`,
    );
    const prisma = {
      user: {
        findUniqueOrThrow: () => Promise.resolve({ passwordHash: 'x' }),
      },
      userTwoFactor: {
        findUnique: () => Promise.resolve({ ...row, secretEncrypted }),
        updateMany: () => Promise.resolve({ count: 0 }),
        deleteMany: () => Promise.resolve({ count: 0 }),
      },
      $transaction: (run: (tx: unknown) => Promise<unknown>) => run(prisma),
    };
    service = new TwoFactorService(
      prisma as unknown as PrismaService,
      {} as PasswordHasher,
      {
        confirm: () => Promise.resolve('app'),
      } as unknown as ConfirmationService,
      { notify } as unknown as SecurityNotifier,
      { recordAccount } as unknown as AuditService,
    );
  });

  const auth = (twoFactorEnabled: boolean) =>
    ({
      user: { id: USER, email: 'a@b.com', platformRole: null },
      memberships: [],
      twoFactorEnabled,
    }) as unknown as AuthSession;

  it('a ativação não conclui com um segredo que foi trocado', async () => {
    await expect(
      service.enable(auth(false), totpCodeAt(secret, Date.now()), client),
    ).rejects.toMatchObject({ code: 'TWO_FACTOR_SETUP_MISSING' });
    expect(notify).not.toHaveBeenCalled();
  });

  it('não gera códigos para um 2FA que foi desligado', async () => {
    await expect(
      service.regenerateRecoveryCodes(auth(true), proof, client),
    ).rejects.toMatchObject({ code: 'TWO_FACTOR_NOT_ENABLED' });
    await expect(
      service.disable(auth(true), proof, client),
    ).rejects.toMatchObject({ code: 'TWO_FACTOR_NOT_ENABLED' });
    expect(notify).not.toHaveBeenCalled();
    expect(recordAccount).not.toHaveBeenCalled();
  });

  it('nenhum código vale com o 2FA desligado', async () => {
    await expect(
      service.consumeCode(
        { id: USER, platformRole: null, memberships: [] },
        '123456',
        client,
      ),
    ).resolves.toBeNull();
  });
});
