import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { ApiError, errorMessage, NETWORK_ERROR, TIMEOUT } from './api-error';
import { apiUrl } from './api-url';
import { api, MAX_BODY_BYTES, MAX_IMAGE_BYTES, toApiError } from './client';

const URL = apiUrl('/teste');

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  const error: unknown = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

describe('api', () => {
  it('devolve só os dados, e manda os parâmetros', async () => {
    server.use(
      http.get(URL, ({ request }) =>
        HttpResponse.json({ q: request.url.split('?')[1] }),
      ),
    );
    expect(await api.get('/teste', { params: { pagina: 2 } })).toEqual({
      q: 'pagina=2',
    });
  });

  it.each(['post', 'put', 'patch'] as const)(
    '%s manda o corpo em JSON, com os cookies',
    async (method) => {
      server.use(
        http[method](URL, async ({ request }) =>
          HttpResponse.json({
            type: request.headers.get('content-type'),
            credentials: request.credentials,
            body: await request.json(),
          }),
        ),
      );
      expect(await api[method]('/teste', { nome: 'João' })).toEqual({
        type: 'application/json',
        credentials: 'include',
        body: { nome: 'João' },
      });
    },
  );

  it('delete aceita a resposta vazia', async () => {
    server.use(http.delete(URL, () => new HttpResponse(null, { status: 204 })));
    await expect(api.delete('/teste')).resolves.toBeFalsy();
  });

  it('a recusa traz o código, a mensagem, os campos e o ID do pedido', async () => {
    server.use(
      http.post(URL, () =>
        apiErrorResponse(400, 'VALIDATION_ERROR', 'cpf: CPF inválido.', {
          fields: { cpf: ['CPF inválido.', 'outra'], nome: [], x: 'y' },
        }),
      ),
    );
    const error = await failure(api.post('/teste', {}));

    expect(error).toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
      message: 'cpf: CPF inválido.',
      requestId: 'pedido-de-teste',
      isConnectivity: false,
    });
    expect(error.fields).toEqual({ cpf: 'CPF inválido.' });
  });

  it.each([
    [1, 'Tente de novo em 1 segundo.'],
    [41.2, 'Tente de novo em 42 segundos.'],
    [60, 'Tente de novo em 1 minuto.'],
    [900, 'Tente de novo em 15 minutos.'],
    [0, 'Aguarde e tente de novo.'],
    [undefined, 'Aguarde e tente de novo.'],
  ])('o 429 com espera de %s s diz "%s"', async (retryInSeconds, end) => {
    server.use(
      http.get(URL, () =>
        apiErrorResponse(
          429,
          'RATE_LIMITED',
          'Muitas tentativas em pouco tempo. Aguarde e tente de novo.',
          { retryInSeconds },
        ),
      ),
    );
    expect((await failure(api.get('/teste'))).message).toBe(
      `Muitas tentativas em pouco tempo. ${end}`,
    );
  });

  it.each([
    [
      502,
      'O sistema está indisponível no momento. Tente de novo em instantes.',
    ],
    [404, 'Não foi possível atender a requisição.'],
  ])('um %s que não veio da API tem texto próprio', async (status, message) => {
    server.use(
      http.get(URL, () => HttpResponse.html('<h1>x</h1>', { status })),
    );
    expect(await failure(api.get('/teste'))).toMatchObject({
      status,
      message,
      code: 'UNKNOWN',
      requestId: null,
      fields: {},
    });
  });

  it('a queda de conexão', async () => {
    server.use(http.get(URL, () => HttpResponse.error()));
    expect(await failure(api.get('/teste'))).toMatchObject({
      code: NETWORK_ERROR,
      status: null,
      isConnectivity: true,
      message:
        'Sem conexão com o servidor. Confira a sua internet e tente de novo.',
    });
  });

  it('a demora', async () => {
    server.use(
      http.get(URL, async () => {
        await delay(300);
        return HttpResponse.json({});
      }),
    );
    expect(await failure(api.get('/teste', { timeout: 30 }))).toMatchObject({
      code: TIMEOUT,
      isConnectivity: true,
      message: 'O servidor demorou para responder. Tente de novo em instantes.',
    });
  });

  it('um pedido cancelado não vira ApiError', async () => {
    const abort = new AbortController();
    abort.abort();
    await expect(
      api.get('/teste', { signal: abort.signal }),
    ).rejects.not.toBeInstanceOf(ApiError);
  });

  it('o que não é do axios passa igual', () => {
    const bug = new TypeError('x');
    expect(toApiError(bug)).toBe(bug);
  });
});

describe('envio acima de 1 MB', () => {
  const received = vi.fn();
  const accept = () => {
    received.mockReset();
    server.use(
      http.post(URL, () => {
        received();
        return new HttpResponse(null, { status: 204 });
      }),
    );
  };

  it.each([
    ['texto', () => 'x'.repeat(MAX_BODY_BYTES + 1)],
    ['objeto', () => ({ x: 'x'.repeat(MAX_BODY_BYTES) })],
    // Cada "ã" ocupa 2 bytes.
    ['acentos', () => 'ã'.repeat(MAX_BODY_BYTES / 2 + 1)],
    ['arquivo', () => new Blob(['x'.repeat(MAX_BODY_BYTES + 1)])],
    ['bytes', () => new Uint8Array(MAX_BODY_BYTES + 1)],
  ])('%s: recusa sem mandar', async (_name, body) => {
    accept();
    expect(await failure(api.post('/teste', body()))).toMatchObject({
      code: 'PAYLOAD_TOO_LARGE',
      status: 413,
      message: 'O envio passou do tamanho máximo permitido.',
    });
    expect(received).not.toHaveBeenCalled();
  });

  it('o limite exato passa', async () => {
    accept();
    await api.post('/teste', 'x'.repeat(MAX_BODY_BYTES));
    expect(received).toHaveBeenCalledTimes(1);
  });

  it('a imagem vai em bytes, com o tipo dela, até 2 MB', async () => {
    let type: string | null = null;
    server.use(
      http.put(URL, ({ request }) => {
        type = request.headers.get('Content-Type');
        return HttpResponse.json({ ok: true });
      }),
    );
    const image = (size: number) =>
      new Blob([new Uint8Array(size)], { type: 'image/png' });
    await api.sendImage('/teste', image(MAX_IMAGE_BYTES));
    expect(type).toBe('image/png');
    expect(
      await failure(api.sendImage('/teste', image(MAX_IMAGE_BYTES + 1))),
    ).toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
  });
});

describe('errorMessage', () => {
  it('só mostra o texto que veio da API', () => {
    expect(
      errorMessage(new ApiError({ code: 'X', message: 'Sala ocupada.' })),
    ).toBe('Sala ocupada.');
    expect(errorMessage(new TypeError('x is undefined'))).toBe(
      'Ocorreu um erro inesperado. Tente de novo em instantes.',
    );
    expect(errorMessage(null, 'Não deu para salvar.')).toBe(
      'Não deu para salvar.',
    );
  });
});
