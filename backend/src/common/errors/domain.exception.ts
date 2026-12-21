import { HttpException } from '@nestjs/common';
import { type ErrorCode, STATUS_BY_CODE } from './error-codes';

export interface DomainExceptionPayload {
  code: ErrorCode;
  /** Texto em português, para a pessoa que usa o sistema. */
  message: string;
  details?: unknown;
  /** Só quando o status for outro que o padrão do código. */
  status?: number;
}

/**
 * Erro de regra de negócio: leva o código, além do status. O filtro de erros
 * o devolve no formato comum, `{ error: { code, message, details }, ... }`.
 * É o jeito de recusar uma ação na API: as exceções do Nest sem mensagem em
 * português saem com o texto padrão do status.
 */
export class DomainException extends HttpException {
  readonly code: ErrorCode;
  readonly details: unknown;

  constructor(payload: DomainExceptionPayload) {
    const status = payload.status ?? STATUS_BY_CODE[payload.code];
    super(
      {
        statusCode: status,
        message: payload.message,
        code: payload.code,
        details: payload.details ?? null,
      },
      status,
    );
    this.code = payload.code;
    this.details = payload.details ?? null;
  }
}
