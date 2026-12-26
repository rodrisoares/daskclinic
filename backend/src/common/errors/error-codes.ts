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

  /** E-mail ou senha errados. `details.captchaRequired` avisa da próxima. */
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  /** Login bloqueado. `details`: `unlockAt`, `retryInSeconds`, `supportCode`. */
  LOGIN_LOCKED: 'LOGIN_LOCKED',
  /** Falta a verificação de robô, ou ela não valeu. */
  CAPTCHA_REQUIRED: 'CAPTCHA_REQUIRED',
  /** Senha certa, mas sem acesso: conta ou vínculos desativados. */
  ACCOUNT_DISABLED: 'ACCOUNT_DISABLED',
  /** A senha temporária venceu. `details`: `expiredAt`, `setByName`, `clinicName`. */
  TEMP_PASSWORD_EXPIRED: 'TEMP_PASSWORD_EXPIRED',
  /** Senha certa, mas bloqueada pelo "não fui eu": falta criar outra. */
  PASSWORD_LOCKED: 'PASSWORD_LOCKED',
  /** A sessão acabou: volta para o login. */
  SESSION_ENDED: 'SESSION_ENDED',
  /** Outra aba acabou de renovar a sessão: basta repetir o pedido. */
  REFRESH_ROTATED: 'REFRESH_ROTATED',
  /** O pedido não veio do nosso front, ou sem o `X-CSRF-Token` da sessão. */
  CSRF_INVALID: 'CSRF_INVALID',
  /** Falta trocar a senha temporária antes de usar o sistema. */
  PASSWORD_CHANGE_REQUIRED: 'PASSWORD_CHANGE_REQUIRED',
  /** Falta configurar o 2FA antes de usar o sistema. */
  TWO_FACTOR_SETUP_REQUIRED: 'TWO_FACTOR_SETUP_REQUIRED',
  /** Falta escolher a clínica. */
  CLINIC_REQUIRED: 'CLINIC_REQUIRED',
  /** Falta aceitar a versão nova de um documento. */
  LEGAL_ACCEPTANCE_REQUIRED: 'LEGAL_ACCEPTANCE_REQUIRED',
  /** A clínica foi bloqueada pela DaskClinic. */
  CLINIC_BLOCKED: 'CLINIC_BLOCKED',
  /** Sem assinatura válida: dá para ver, mas não para alterar. */
  CLINIC_READ_ONLY: 'CLINIC_READ_ONLY',
  /** A versão enviada não é a que a pessoa precisa aceitar agora. */
  LEGAL_VERSION_OUTDATED: 'LEGAL_VERSION_OUTDATED',
  /** A senha pedida para confirmar uma ação está errada. */
  INVALID_PASSWORD: 'INVALID_PASSWORD',
  /** A senha nova é igual à atual. */
  PASSWORD_REUSED: 'PASSWORD_REUSED',
  /** O link de redefinição venceu ou já foi usado. */
  RESET_LINK_INVALID: 'RESET_LINK_INVALID',
  /** O link "não fui eu" venceu ou já foi usado. */
  NOT_ME_LINK_INVALID: 'NOT_ME_LINK_INVALID',
  /** O e-mail novo é igual ao atual. */
  EMAIL_UNCHANGED: 'EMAIL_UNCHANGED',
  /** A troca de e-mail foi cancelada ou concluída em outra aba. */
  EMAIL_CHANGE_MISSING: 'EMAIL_CHANGE_MISSING',
  /** O link que confirma o e-mail novo venceu ou já foi usado. */
  EMAIL_LINK_INVALID: 'EMAIL_LINK_INVALID',
  /** Código do e-mail errado. `details.attemptsLeft`. */
  EMAIL_CODE_INVALID: 'EMAIL_CODE_INVALID',
  /** O código do e-mail venceu ou gastou as tentativas: falta outro. */
  EMAIL_CODE_EXPIRED: 'EMAIL_CODE_EXPIRED',
  /** O e-mail do cadastro é de um serviço de endereços temporários. */
  EMAIL_DISPOSABLE: 'EMAIL_DISPOSABLE',
  /** O e-mail do cadastro já recebeu os códigos desta hora. */
  SIGNUP_EMAIL_LIMITED: 'SIGNUP_EMAIL_LIMITED',
  /** O cadastro foi confirmado, venceu ou não existe. */
  SIGNUP_MISSING: 'SIGNUP_MISSING',
  /** Todas as vagas estão ocupadas. */
  NO_FREE_SEAT: 'NO_FREE_SEAT',
  /** Já há uma conta com este e-mail: o caminho é o convite. */
  EMAIL_HAS_ACCOUNT: 'EMAIL_HAS_ACCOUNT',
  /** O convite foi aceito, cancelado ou trocado por outro. */
  INVITE_INVALID: 'INVITE_INVALID',
  /** O convite passou dos 7 dias: falta pedir outro. */
  INVITE_EXPIRED: 'INVITE_EXPIRED',
  /** A etapa do código acabou: volta para a senha. */
  TWO_FACTOR_TICKET_INVALID: 'TWO_FACTOR_TICKET_INVALID',
  /** Código errado ou já usado. No login, `details.attemptsLeft`. */
  TWO_FACTOR_CODE_INVALID: 'TWO_FACTOR_CODE_INVALID',
  /** A ativação venceu ou foi reaberta em outra aba. */
  TWO_FACTOR_SETUP_MISSING: 'TWO_FACTOR_SETUP_MISSING',
  TWO_FACTOR_ALREADY_ENABLED: 'TWO_FACTOR_ALREADY_ENABLED',
  TWO_FACTOR_NOT_ENABLED: 'TWO_FACTOR_NOT_ENABLED',
  /** O 2FA desta conta é obrigatório e não pode ser desligado. */
  TWO_FACTOR_MANDATORY: 'TWO_FACTOR_MANDATORY',
  /** No acesso de suporte, sem as alterações liberadas. */
  SUPPORT_READ_ONLY: 'SUPPORT_READ_ONLY',
  /** Sempre fechado no acesso de suporte. */
  SUPPORT_CLOSED: 'SUPPORT_CLOSED',
  /** Os 15 minutos acabaram: falta renovar ou encerrar. */
  SUPPORT_TIME_UP: 'SUPPORT_TIME_UP',
  /** O acesso de suporte terminou: a tela ainda não sabe. */
  SUPPORT_ENDED: 'SUPPORT_ENDED',
  /** Já há um acesso aberto. `details`: `clinicName` e `viewedAsName`. */
  SUPPORT_ALREADY_OPEN: 'SUPPORT_ALREADY_OPEN',
  /** O arquivo passa do tamanho aceito. `details.maxBytes`. */
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  /** O conteúdo não é de um dos formatos aceitos. */
  FILE_TYPE_INVALID: 'FILE_TYPE_INVALID',
  /** O espaço da clínica para arquivos acabou. */
  STORAGE_FULL: 'STORAGE_FULL',
  /** O nome no link é de outra clínica, está reservado ou é do sistema. */
  SLUG_TAKEN: 'SLUG_TAKEN',
  /** As trocas do nome no link acabaram. `details.nextAt`: quando cabe outra. */
  SLUG_CHANGE_LIMIT: 'SLUG_CHANGE_LIMIT',
  /** Um feriado ou recesso numa data que já passou. */
  PAST_DATE: 'PAST_DATE',
  /** Já há um feriado, ou um recesso, no dia. */
  DATE_TAKEN: 'DATE_TAKEN',
  /** Já há um serviço, uma categoria ou uma etiqueta com o mesmo nome na clínica. */
  NAME_TAKEN: 'NAME_TAKEN',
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
  INVALID_CREDENTIALS: HttpStatus.UNAUTHORIZED,
  LOGIN_LOCKED: HttpStatus.TOO_MANY_REQUESTS,
  CAPTCHA_REQUIRED: HttpStatus.BAD_REQUEST,
  ACCOUNT_DISABLED: HttpStatus.FORBIDDEN,
  TEMP_PASSWORD_EXPIRED: HttpStatus.FORBIDDEN,
  PASSWORD_LOCKED: HttpStatus.FORBIDDEN,
  SESSION_ENDED: HttpStatus.UNAUTHORIZED,
  REFRESH_ROTATED: HttpStatus.CONFLICT,
  CSRF_INVALID: HttpStatus.FORBIDDEN,
  PASSWORD_CHANGE_REQUIRED: HttpStatus.FORBIDDEN,
  TWO_FACTOR_SETUP_REQUIRED: HttpStatus.FORBIDDEN,
  CLINIC_REQUIRED: HttpStatus.FORBIDDEN,
  LEGAL_ACCEPTANCE_REQUIRED: HttpStatus.FORBIDDEN,
  CLINIC_BLOCKED: HttpStatus.FORBIDDEN,
  CLINIC_READ_ONLY: HttpStatus.FORBIDDEN,
  LEGAL_VERSION_OUTDATED: HttpStatus.CONFLICT,
  INVALID_PASSWORD: HttpStatus.BAD_REQUEST,
  PASSWORD_REUSED: HttpStatus.BAD_REQUEST,
  RESET_LINK_INVALID: HttpStatus.BAD_REQUEST,
  NOT_ME_LINK_INVALID: HttpStatus.BAD_REQUEST,
  EMAIL_UNCHANGED: HttpStatus.BAD_REQUEST,
  EMAIL_CHANGE_MISSING: HttpStatus.CONFLICT,
  EMAIL_LINK_INVALID: HttpStatus.BAD_REQUEST,
  EMAIL_CODE_INVALID: HttpStatus.BAD_REQUEST,
  EMAIL_CODE_EXPIRED: HttpStatus.BAD_REQUEST,
  EMAIL_DISPOSABLE: HttpStatus.BAD_REQUEST,
  SIGNUP_EMAIL_LIMITED: HttpStatus.TOO_MANY_REQUESTS,
  SIGNUP_MISSING: HttpStatus.CONFLICT,
  NO_FREE_SEAT: HttpStatus.CONFLICT,
  EMAIL_HAS_ACCOUNT: HttpStatus.CONFLICT,
  INVITE_INVALID: HttpStatus.BAD_REQUEST,
  INVITE_EXPIRED: HttpStatus.CONFLICT,
  TWO_FACTOR_TICKET_INVALID: HttpStatus.UNAUTHORIZED,
  TWO_FACTOR_CODE_INVALID: HttpStatus.BAD_REQUEST,
  TWO_FACTOR_SETUP_MISSING: HttpStatus.CONFLICT,
  TWO_FACTOR_ALREADY_ENABLED: HttpStatus.CONFLICT,
  TWO_FACTOR_NOT_ENABLED: HttpStatus.CONFLICT,
  TWO_FACTOR_MANDATORY: HttpStatus.FORBIDDEN,
  SUPPORT_READ_ONLY: HttpStatus.FORBIDDEN,
  SUPPORT_CLOSED: HttpStatus.FORBIDDEN,
  SUPPORT_TIME_UP: HttpStatus.FORBIDDEN,
  SUPPORT_ENDED: HttpStatus.FORBIDDEN,
  SUPPORT_ALREADY_OPEN: HttpStatus.CONFLICT,
  FILE_TOO_LARGE: HttpStatus.PAYLOAD_TOO_LARGE,
  FILE_TYPE_INVALID: HttpStatus.BAD_REQUEST,
  STORAGE_FULL: HttpStatus.CONFLICT,
  SLUG_TAKEN: HttpStatus.CONFLICT,
  SLUG_CHANGE_LIMIT: HttpStatus.CONFLICT,
  PAST_DATE: HttpStatus.BAD_REQUEST,
  DATE_TAKEN: HttpStatus.CONFLICT,
  NAME_TAKEN: HttpStatus.CONFLICT,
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
