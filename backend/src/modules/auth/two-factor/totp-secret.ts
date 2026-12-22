import { openSecret, sealSecret } from '../../../common/crypto/secret-box';
import { authConfig } from '../../../config/auth-config';

/** O segredo cifrado só abre na linha do dono dele. */
const contextOf = (userId: string) => `two-factor:${userId}`;

export const sealTotpSecret = (userId: string, secret: string): string =>
  sealSecret(secret, authConfig().twoFactorKey, contextOf(userId));

export const openTotpSecret = (userId: string, sealed: string): string =>
  openSecret(sealed, authConfig().twoFactorKey, contextOf(userId));
