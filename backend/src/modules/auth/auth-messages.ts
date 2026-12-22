import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';

export const sessionEnded = () =>
  new DomainException({
    code: ErrorCode.SESSION_ENDED,
    message: 'A sua sessão terminou. Entre de novo.',
  });

export const invalidPassword = () =>
  new DomainException({
    code: ErrorCode.INVALID_PASSWORD,
    message: 'Senha incorreta.',
  });

export const tooManyAttempts = (retryInSeconds: number) =>
  new DomainException({
    code: ErrorCode.RATE_LIMITED,
    message: 'Muitas tentativas. Espere um pouco e tente de novo.',
    details: { retryInSeconds },
  });
