/** Falhas em que a API não respondeu. Os outros códigos vêm dela. */
export const NETWORK_ERROR = 'NETWORK_ERROR';
export const TIMEOUT = 'TIMEOUT';

interface ApiErrorInit {
  code: string;
  /** Texto em português, pronto para a tela. */
  message: string;
  status?: number | null;
  details?: unknown;
  requestId?: string | null;
}

/** Toda falha de um pedido à API chega às telas assim. */
export class ApiError extends Error {
  override readonly name = 'ApiError';
  readonly code: string;
  /** `null` quando a API não respondeu. */
  readonly status: number | null;
  readonly details: unknown;
  /** O ID do pedido, para achar a linha no log da API. */
  readonly requestId: string | null;

  constructor({ code, message, status, details, requestId }: ApiErrorInit) {
    super(message);
    this.code = code;
    this.status = status ?? null;
    this.details = details ?? null;
    this.requestId = requestId ?? null;
  }

  /** O pedido não teve resposta: sem conexão ou demora demais. */
  get isConnectivity(): boolean {
    return this.code === NETWORK_ERROR || this.code === TIMEOUT;
  }

  /** As mensagens por campo de um envio recusado (`details.fields`). */
  get fields(): Record<string, string> {
    const fields = (this.details as { fields?: unknown } | null)?.fields;
    if (typeof fields !== 'object' || fields === null) return {};
    return Object.fromEntries(
      Object.entries(fields).flatMap(([field, messages]) => {
        const first: unknown = Array.isArray(messages) ? messages[0] : null;
        return typeof first === 'string' ? [[field, first]] : [];
      }),
    );
  }
}

const UNEXPECTED = 'Ocorreu um erro inesperado. Tente de novo em instantes.';

/** A sessão acabou: a pessoa já vai para o login, que explica. */
export const isSessionOver = (error: unknown): boolean =>
  error instanceof ApiError &&
  (error.code === 'SESSION_ENDED' || error.code === 'UNAUTHORIZED');

/**
 * O texto de um erro para a tela. O de um erro que não veio da API é técnico e
 * fica de fora.
 */
export function errorMessage(error: unknown, fallback = UNEXPECTED): string {
  return error instanceof ApiError ? error.message : fallback;
}
