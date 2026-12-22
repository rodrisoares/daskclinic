import axios, { isAxiosError, isCancel } from 'axios';
import type { AxiosRequestConfig, AxiosResponse } from 'axios';
import { ApiError, NETWORK_ERROR, TIMEOUT } from './api-error';
import { apiUrl } from './api-url';

export const REQUEST_TIMEOUT_MS = 15_000;

/** O maior corpo que a API lê (o limite padrão do Fastify). */
export const MAX_BODY_BYTES = 1024 * 1024;

/**
 * Recusa um envio grande antes de mandar. A API responderia 413 e fecharia a
 * conexão no meio do envio, e o navegador veria só a queda. O `FormData` fica
 * de fora: os arquivos têm o limite da rota deles.
 */
function refuseLargeBody(data: unknown): unknown {
  let size = 0;
  if (typeof data === 'string') size = new Blob([data]).size;
  else if (data instanceof Blob) size = data.size;
  else if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
    size = data.byteLength;
  }
  if (size > MAX_BODY_BYTES) {
    throw new ApiError({
      code: 'PAYLOAD_TOO_LARGE',
      message: 'O envio passou do tamanho máximo permitido.',
      status: 413,
    });
  }
  return data;
}

const http = axios.create({
  baseURL: apiUrl(),
  timeout: REQUEST_TIMEOUT_MS,
  // A sessão vai em cookies que o JavaScript não lê.
  withCredentials: true,
  transformRequest: [
    ...[axios.defaults.transformRequest ?? []].flat(),
    refuseLargeBody,
  ],
});

http.interceptors.response.use(undefined, (error: unknown) => {
  // Um pedido cancelado (a tela fechou) não é falha.
  if (isCancel(error)) throw error;
  throw toApiError(error);
});

/** Traduz a falha do axios. O que não é dele (um defeito nosso) passa igual. */
export function toApiError(error: unknown): unknown {
  if (!isAxiosError(error)) return error;
  if (error.response) return fromResponse(error.response);
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return new ApiError({
      code: TIMEOUT,
      message: 'O servidor demorou para responder. Tente de novo em instantes.',
    });
  }
  if (error.code === 'ERR_NETWORK') {
    return new ApiError({
      code: NETWORK_ERROR,
      message:
        'Sem conexão com o servidor. Confira a sua internet e tente de novo.',
    });
  }
  return error;
}

function fromResponse(response: AxiosResponse<unknown>): ApiError {
  const { status, headers } = response;
  const body = response.data as {
    error?: { code?: unknown; message?: unknown; details?: unknown };
  } | null;
  const { code, message, details } = body?.error ?? {};
  const requestId: unknown = headers['x-request-id'];
  const common = {
    status,
    details,
    requestId: typeof requestId === 'string' ? requestId : null,
  };
  if (typeof code !== 'string' || typeof message !== 'string') {
    // Quem respondeu não foi a API, e sim algo no caminho (um proxy).
    return new ApiError({
      ...common,
      code: 'UNKNOWN',
      message:
        status >= 500
          ? 'O sistema está indisponível no momento. Tente de novo em instantes.'
          : 'Não foi possível atender a requisição.',
    });
  }
  return new ApiError({
    ...common,
    code,
    message: status === 429 ? withWait(message, details) : message,
  });
}

/** Junta a espera ao texto do 429: "Tente de novo em 42 segundos." */
function withWait(message: string, details: unknown): string {
  const seconds = (details as { retryInSeconds?: unknown } | null)
    ?.retryInSeconds;
  if (typeof seconds !== 'number' || !(seconds > 0)) return message;
  const [amount, unit] =
    seconds < 60
      ? [Math.ceil(seconds), 'segundo']
      : [Math.ceil(seconds / 60), 'minuto'];
  const first = message.split('. ')[0].replace(/\.$/, '');
  return `${first}. Tente de novo em ${amount} ${unit}${amount === 1 ? '' : 's'}.`;
}

type Options = Pick<AxiosRequestConfig, 'params' | 'signal' | 'timeout'>;

async function request<T>(config: AxiosRequestConfig): Promise<T> {
  return (await http.request<T>(config)).data;
}

/**
 * Os pedidos à API: `api.get<Room[]>('/rooms', { signal })`. Devolvem os dados
 * da resposta, e toda falha chega como `ApiError`.
 */
export const api = {
  get: <T>(url: string, options?: Options) =>
    request<T>({ ...options, method: 'GET', url }),
  post: <T = void>(url: string, data?: unknown, options?: Options) =>
    request<T>({ ...options, method: 'POST', url, data }),
  put: <T = void>(url: string, data?: unknown, options?: Options) =>
    request<T>({ ...options, method: 'PUT', url, data }),
  patch: <T = void>(url: string, data?: unknown, options?: Options) =>
    request<T>({ ...options, method: 'PATCH', url, data }),
  delete: <T = void>(url: string, options?: Options) =>
    request<T>({ ...options, method: 'DELETE', url }),
};
