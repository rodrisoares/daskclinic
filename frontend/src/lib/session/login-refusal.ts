import { ApiError, errorMessage } from '@/lib/api/api-error';

/** O que a API conta quando recusa uma senha. */
export interface LoginDetails {
  attemptsLeft?: number;
  captchaRequired?: boolean;
  retryInSeconds?: number;
  supportCode?: string;
}

export interface LoginFailure {
  title: string;
  detail?: string;
  /** A senha foi bloqueada: só criando outra. */
  locked?: boolean;
}

export const loginDetails = (error: unknown): LoginDetails =>
  (error instanceof ApiError && error.details) ?? {};

const attemptsText = (left: number) =>
  `${left === 1 ? 'Resta 1 tentativa' : `Restam ${left} tentativas`} antes de a entrada ficar bloqueada por 30 minutos.`;

/** O aviso de uma senha recusada, no login e no convite. */
export function loginFailure(error: unknown): LoginFailure {
  const code = error instanceof ApiError ? error.code : '';
  const { attemptsLeft } = loginDetails(error);
  return {
    title: errorMessage(error),
    ...(code === 'INVALID_CREDENTIALS' &&
      attemptsLeft !== undefined && { detail: attemptsText(attemptsLeft) }),
    ...(code === 'PASSWORD_LOCKED' && { locked: true }),
  };
}
