import { HttpStatus } from '@nestjs/common';

/**
 * Códigos de erro da API, que o front usa para decidir o que fazer. A
 * mensagem vai em português para a pessoa; o código não muda com o texto.
 * Cada área acrescenta aqui os seus códigos, com o status e um comentário.
 */
export const ErrorCode = {
  /** Dados recusados pela validação, ou corpo que não é um JSON válido. */
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  /** Requisição recusada sem um motivo mais específico (outros 4xx). */
  BAD_REQUEST: 'BAD_REQUEST',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  /** O registro mudou ou depende de outro (409 sem código próprio). */
  CONFLICT: 'CONFLICT',
  /** Já existe um registro com o mesmo valor num campo único. */
  ALREADY_EXISTS: 'ALREADY_EXISTS',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
  /** Limite de tentativas. `details.retryInSeconds` diz quando tentar de novo. */
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  /** A API está no ar, mas uma peça dela (o banco) não respondeu. */
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export const STATUS_BY_CODE: Record<ErrorCode, number> = {
  VALIDATION_ERROR: HttpStatus.BAD_REQUEST,
  BAD_REQUEST: HttpStatus.BAD_REQUEST,
  UNAUTHORIZED: HttpStatus.UNAUTHORIZED,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  CONFLICT: HttpStatus.CONFLICT,
  ALREADY_EXISTS: HttpStatus.CONFLICT,
  PAYLOAD_TOO_LARGE: HttpStatus.PAYLOAD_TOO_LARGE,
  UNSUPPORTED_MEDIA_TYPE: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
  RATE_LIMITED: HttpStatus.TOO_MANY_REQUESTS,
  INTERNAL_ERROR: HttpStatus.INTERNAL_SERVER_ERROR,
  SERVICE_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
};

/** O código de um status quando a exceção não traz um próprio. */
const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.VALIDATION_ERROR,
  [HttpStatus.UNAUTHORIZED]: ErrorCode.UNAUTHORIZED,
  [HttpStatus.FORBIDDEN]: ErrorCode.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ErrorCode.NOT_FOUND,
  [HttpStatus.CONFLICT]: ErrorCode.CONFLICT,
  [HttpStatus.PAYLOAD_TOO_LARGE]: ErrorCode.PAYLOAD_TOO_LARGE,
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: ErrorCode.UNSUPPORTED_MEDIA_TYPE,
  [HttpStatus.TOO_MANY_REQUESTS]: ErrorCode.RATE_LIMITED,
  [HttpStatus.SERVICE_UNAVAILABLE]: ErrorCode.SERVICE_UNAVAILABLE,
};

export function codeFromStatus(status: number): ErrorCode {
  const code = CODE_BY_STATUS[status];
  if (code) return code;
  return status < 500 ? ErrorCode.BAD_REQUEST : ErrorCode.INTERNAL_ERROR;
}

/** Texto padrão de cada status, quando a exceção não traz um em português. */
const MESSAGE_BY_STATUS: Partial<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'Dados inválidos.',
  [HttpStatus.UNAUTHORIZED]: 'Entre na sua conta para continuar.',
  [HttpStatus.FORBIDDEN]: 'Você não tem permissão para fazer isso.',
  [HttpStatus.NOT_FOUND]: 'Não encontrado.',
  [HttpStatus.METHOD_NOT_ALLOWED]: 'Método não permitido neste endereço.',
  [HttpStatus.CONFLICT]:
    'O registro mudou enquanto você editava. Atualize a página e tente de novo.',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'O envio passou do tamanho máximo permitido.',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: 'Formato de envio não aceito.',
  [HttpStatus.TOO_MANY_REQUESTS]:
    'Muitas tentativas em pouco tempo. Aguarde e tente de novo.',
  [HttpStatus.INTERNAL_SERVER_ERROR]:
    'Ocorreu um erro inesperado. Tente de novo em instantes.',
  [HttpStatus.SERVICE_UNAVAILABLE]:
    'O sistema está indisponível no momento. Tente de novo em instantes.',
};

export function messageFromStatus(status: number): string {
  return (
    MESSAGE_BY_STATUS[status] ??
    (status < 500
      ? 'Não foi possível atender a requisição.'
      : (MESSAGE_BY_STATUS[HttpStatus.INTERNAL_SERVER_ERROR] as string))
  );
}
