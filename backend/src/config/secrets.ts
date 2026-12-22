import { randomBytes } from 'node:crypto';
import { parseSecretBoxKey } from '../common/crypto/secret-box';
import { JWT_SECRET_MIN_LENGTH } from './auth-config';

type Env = Record<string, string | undefined>;

/**
 * As chaves do login que faltam no ambiente, já sorteadas. Uma que existe e
 * serve nunca é trocada: isso encerraria as sessões ou perderia o 2FA de todos.
 */
export function missingSecrets(env: Env): Record<string, string> {
  const missing: Record<string, string> = {};
  if ((env.JWT_SECRET?.trim().length ?? 0) < JWT_SECRET_MIN_LENGTH) {
    missing.JWT_SECRET = randomBytes(48).toString('base64url');
  }
  if (!parseSecretBoxKey(env.TWO_FACTOR_ENCRYPTION_KEY)) {
    missing.TWO_FACTOR_ENCRYPTION_KEY = randomBytes(32).toString('base64');
  }
  return missing;
}
