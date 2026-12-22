import type { PrismaService } from '../../../prisma/prisma.service';
import { sealSecret } from '../../../common/crypto/secret-box';
import { TEST_AUTH_ENV } from '../../../test/api/test-api';
import type { AuthSession } from '../auth-types';
import type { ConfirmationService } from '../confirmation.service';
import type { PasswordHasher } from '../password-hasher';
import type { SecurityNotifier } from '../security-notifier';
import { generateTotpSecret, totpCodeAt } from './totp';
import { TwoFactorService } from './two-factor.service';

const USER = '00000001-0000-4000-8000-000000000000';
const client = { ip: '203.0.113.7', userAgent: '' };

/** O que outra aba muda entre a leitura e a gravação. */
describe('2FA mudado em outra aba no meio do pedido', () => {
  const secret = generateTotpSecret();
  const notify = jest.fn();
  const row = { userId: USER, enabledAt: null as Date | null };
  let service: TwoFactorService;

  beforeEach(() => {
    Object.assign(process.env, TEST_AUTH_ENV);
    notify.mockReset();
    const secretEncrypted = sealSecret(
      secret,
      Buffer.alloc(32, 7),
      `two-factor:${USER}`,
    );
    service = new TwoFactorService(
      {
        userTwoFactor: {
          findUnique: () => Promise.resolve({ ...row, secretEncrypted }),
          updateMany: () => Promise.resolve({ count: 0 }),
        },
      } as unknown as PrismaService,
      {} as PasswordHasher,
      {
        confirm: () => Promise.resolve('app'),
      } as unknown as ConfirmationService,
      { notify } as unknown as SecurityNotifier,
    );
  });

  const auth = (twoFactorEnabled: boolean) =>
    ({ user: { id: USER, email: 'a@b.com' }, twoFactorEnabled }) as AuthSession;

  it('a ativação não conclui com um segredo que foi trocado', async () => {
    await expect(
      service.enable(auth(false), totpCodeAt(secret, Date.now()), client),
    ).rejects.toMatchObject({ code: 'TWO_FACTOR_SETUP_MISSING' });
    expect(notify).not.toHaveBeenCalled();
  });

  it('não gera códigos para um 2FA que foi desligado', async () => {
    await expect(
      service.regenerateRecoveryCodes(auth(true), '1', client),
    ).rejects.toMatchObject({ code: 'TWO_FACTOR_NOT_ENABLED' });
    expect(notify).not.toHaveBeenCalled();
  });

  it('nenhum código vale com o 2FA desligado', async () => {
    await expect(service.consumeCode(USER, '123456')).resolves.toBeNull();
  });
});
