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

/** Falta a verificação de robô, ou a que veio não valeu. */
export const captchaMissing = (wasSent: boolean) =>
  new DomainException({
    code: ErrorCode.CAPTCHA_REQUIRED,
    message: wasSent
      ? 'A verificação não valeu. Faça de novo para continuar.'
      : 'Confirme que você é humano para continuar.',
  });

export const tooManyAttempts = (retryInSeconds: number) =>
  new DomainException({
    code: ErrorCode.RATE_LIMITED,
    message: 'Muitas tentativas. Espere um pouco e tente de novo.',
    details: { retryInSeconds },
  });

export const supportClosed = () =>
  new DomainException({
    code: ErrorCode.SUPPORT_CLOSED,
    message: 'Isto fica sempre fechado no acesso de suporte.',
  });
