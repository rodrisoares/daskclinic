import { createHmac, randomInt } from 'node:crypto';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { authConfig } from '../../config/auth-config';

/** O código de 6 números que confirma um e-mail: no cadastro e na troca. */
export const CODE_TTL_MS = 15 * 60_000;
export const CODE_MAX_ATTEMPTS = 5;

export const newCode = () => String(randomInt(1_000_000)).padStart(6, '0');

/** O banco guarda só isto. O `scope` separa o cadastro da troca. */
export const hashCode = (scope: string, id: string, code: string) =>
  createHmac('sha256', authConfig().twoFactorKey)
    .update(`${scope}:${id}:${code.replace(/\s/g, '')}`)
    .digest('hex');

/** Com `attemptsLeft: 0`, foram as tentativas que acabaram, e não o tempo. */
export const codeExpired = (details?: { attemptsLeft: 0 }) =>
  new DomainException({
    code: ErrorCode.EMAIL_CODE_EXPIRED,
    message: 'Este código não vale mais. Peça outro.',
    details,
  });

export const codeWrong = (attemptsLeft: number) =>
  new DomainException({
    code: ErrorCode.EMAIL_CODE_INVALID,
    message: 'Código incorreto. Confira e tente de novo.',
    details: { attemptsLeft },
  });
