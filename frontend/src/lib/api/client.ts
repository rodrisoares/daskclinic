import axios, { isAxiosError, isCancel } from 'axios';
import type {
  AxiosRequestConfig,
  AxiosRequestHeaders,
  AxiosResponse,
} from 'axios';
import { isIdle } from './activity';
import { ApiError, NETWORK_ERROR, TIMEOUT, isSessionOver } from './api-error';
import { apiUrl } from './api-url';
import {
  getCsrfToken,
  notifySessionEnded,
  notifySessionStale,
} from './session-link';

export const REQUEST_TIMEOUT_MS = 15_000;
/** Uma imagem numa conexão de celular demora mais. */
const IMAGE_TIMEOUT_MS = 60_000;

/** O maior corpo que a API lê (o limite padrão do Fastify). */
export const MAX_BODY_BYTES = 1024 * 1024;
/** As rotas de imagem leem até 2 MB. */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/**
 * Recusa um envio grande antes de mandar. A API responderia 413 e fecharia a
 * conexão no meio do envio, e o navegador veria só a queda.
 */
function refuseLargeBody(data: unknown, headers: AxiosRequestHeaders): unknown {
  let size = 0;
  if (typeof data === 'string') size = new Blob([data]).size;
  else if (data instanceof Blob) size = data.size;
  else if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
    size = data.byteLength;
  }
  const isImage = String(headers['Content-Type']).startsWith('image/');
  if (size > (isImage ? MAX_IMAGE_BYTES : MAX_BODY_BYTES)) {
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

http.interceptors.request.use((config) => {
  // A API confere em toda gravação que o pedido saiu do próprio front.
  if (config.method?.toUpperCase() !== 'GET') {
    config.headers.set('X-CSRF-Token', getCsrfToken());
  }
  if (isIdle()) config.headers.set('X-Idle', '1');
  return config;
});

http.interceptors.response.use(undefined, (error: unknown) => {
  // Um pedido cancelado (a tela fechou) não é falha.
  if (isCancel(error)) throw error;
  throw toApiError(error);
});

let renewing: Promise<void> | null = null;

/** Renova a sessão. Vários pedidos juntos esperam a mesma renovação. */
function renewSession(): Promise<void> {
  renewing ??= http
    .request({ method: 'POST', url: '/auth/refresh' })
    .then(() => undefined)
    .catch((error: unknown) => {
      // Outra aba renovou agora mesmo: os cookies novos já valem para esta.
      if (error instanceof ApiError && error.code === 'REFRESH_ROTATED') return;
      throw error;
    })
    .finally(() => {
      renewing = null;
    });
  return renewing;
}

/** As recusas que mostram que a sessão desta aba está velha. */
const STALE_CODES: ReadonlySet<string> = new Set([
  'CSRF_INVALID',
  'PASSWORD_CHANGE_REQUIRED',
  'TWO_FACTOR_SETUP_REQUIRED',
  'CLINIC_REQUIRED',
  'LEGAL_ACCEPTANCE_REQUIRED',
  'CLINIC_BLOCKED',
  'CLINIC_READ_ONLY',
  'SUPPORT_READ_ONLY',
  'SUPPORT_TIME_UP',
  'SUPPORT_ENDED',
]);

/** Repete o pedido uma vez, quando só o acesso de 15 minutos venceu. */
async function withSession<T>(send: () => Promise<T>): Promise<T> {
  try {
    try {
      return await send();
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'UNAUTHORIZED') {
        throw error;
      }
      await renewSession();
      return await send();
    }
  } catch (error) {
    if (error instanceof ApiError) {
      if (isSessionOver(error)) {
        notifySessionEnded();
      } else if (STALE_CODES.has(error.code)) notifySessionStale();
    }
    throw error;
  }
}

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

function request<T>(config: AxiosRequestConfig): Promise<T> {
  return withSession(async () => (await http.request<T>(config)).data);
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
  /** Manda só os bytes da imagem, com o tipo dela. */
  sendImage: <T = void>(url: string, image: Blob) =>
    request<T>({
      method: 'PUT',
      url,
      data: image,
      headers: { 'Content-Type': image.type },
      timeout: IMAGE_TIMEOUT_MS,
    }),
  patch: <T = void>(url: string, data?: unknown, options?: Options) =>
    request<T>({ ...options, method: 'PATCH', url, data }),
  delete: <T = void>(url: string, options?: Options) =>
    request<T>({ ...options, method: 'DELETE', url }),
};
