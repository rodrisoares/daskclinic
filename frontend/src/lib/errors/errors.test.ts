import { CanceledError } from 'axios';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NETWORK_ERROR } from '@/lib/api/api-error';
import { apiUrl } from '@/lib/api/api-url';
import { server } from '@/test/msw/server';
import {
  MAX_REPORTS_PER_KIND,
  prepareClientError,
  sendClientError,
} from './client-errors';
import { watchLooseErrors } from './loose-errors';

const received = vi.fn<(code: string | null, body: unknown) => void>();

beforeEach(() => {
  received.mockReset();
  window.history.replaceState(null, '', '/app/agenda?paciente=ana#dia');
  server.use(
    http.post(apiUrl('/client-errors'), async ({ request }) => {
      received(request.headers.get('x-request-id'), await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

afterEach(() => window.history.replaceState(null, '', '/'));

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

/** Um erro com a pilha de um arquivo. */
function errorFrom(url: string, message = 'quebrou'): Error {
  const error = new Error(message);
  error.stack = `Error: ${message}\n    at f (${url}:1:2)`;
  return error;
}
const OURS = `${window.location.origin}/assets/index.js`;

describe('envio do erro', () => {
  it('manda uma vez, com o código e o caminho sem a busca', async () => {
    const error = errorFrom(OURS);
    const report = prepareClientError(error, 'screen');
    sendClientError(report);
    sendClientError(prepareClientError(errorFrom(OURS), 'screen'));

    await vi.waitFor(() => expect(received).toHaveBeenCalled());
    await settle();
    expect(received).toHaveBeenCalledTimes(1);
    expect(received).toHaveBeenCalledWith(report?.code, {
      message: 'quebrou',
      stack: error.stack,
      path: '/app/agenda',
      kind: 'screen',
    });
    expect(report?.code).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
  });

  it('corta nos tetos da API e aceita o que não é um erro', () => {
    const error = new Error('m'.repeat(900));
    error.stack = 's'.repeat(9000);
    const body = prepareClientError(error, 'page')?.body;
    expect(body?.message).toHaveLength(500);
    expect(body?.stack).toHaveLength(8000);

    expect(prepareClientError('texto', 'page')?.body).toEqual({
      message: 'Lançado: texto',
      path: '/app/agenda',
      kind: 'page',
    });
    expect(prepareClientError(new RangeError(''), 'page')?.body.message).toBe(
      'RangeError',
    );
  });

  it('para no teto de cada tipo', () => {
    for (let i = 0; i < MAX_REPORTS_PER_KIND; i += 1) {
      expect(prepareClientError(new Error(`e${i}`), 'loose')).not.toBeNull();
    }
    expect(prepareClientError(new Error('mais um'), 'loose')).toBeNull();
    expect(prepareClientError(new Error('mais um'), 'screen')).not.toBeNull();
  });

  it('sem API, não quebra nada', async () => {
    server.use(http.post(apiUrl('/client-errors'), () => HttpResponse.error()));
    sendClientError(prepareClientError(new Error('x'), 'page'));
    sendClientError(null);
    await settle();
    expect(received).not.toHaveBeenCalled();
  });
});

describe('erros soltos', () => {
  let stop: () => void;
  beforeEach(() => {
    stop = watchLooseErrors();
  });
  afterEach(() => stop());

  const loose = (error: unknown, filename = '') =>
    window.dispatchEvent(new ErrorEvent('error', { error, filename }));
  const reject = (reason: unknown) =>
    window.dispatchEvent(
      Object.assign(new Event('unhandledrejection'), { reason }),
    );

  it('manda o erro de um botão e o de uma promessa', async () => {
    loose(errorFrom(OURS, 'do botão'));
    reject(errorFrom(OURS, 'da promessa'));
    reject(
      Object.assign(
        new ApiError({ code: 'CONFLICT', message: 'Não.', status: 409 }),
        { stack: `ApiError: Não.\n    at f (${OURS}:1:2)` },
      ),
    );

    await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(3));
    const sent = received.mock.calls.map(([, body]) => body);
    expect(sent).toContainEqual(
      expect.objectContaining({ message: 'do botão', kind: 'loose' }),
    );
    expect(sent).toContainEqual(
      expect.objectContaining({ message: 'API 409 CONFLICT: Não.' }),
    );
  });

  it('sem endereço na pilha, vale o arquivo do evento', async () => {
    loose('texto lançado', OURS);
    await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(1));
  });

  it('deixa de fora o que não é defeito nosso', async () => {
    loose(errorFrom('chrome-extension://abc/x.js'));
    loose(errorFrom('https://antivirus.com/main.js'));
    // A mensagem cita um endereço nosso, mas o código é de fora.
    loose(errorFrom('https://antivirus.com/main.js', `falhou ${OURS}`));
    loose(null, OURS);
    reject('sem origem');
    reject(new CanceledError());
    reject(new ApiError({ code: NETWORK_ERROR, message: 'x' }));

    await settle();
    expect(received).not.toHaveBeenCalled();
  });

  it('desligado, não manda mais', async () => {
    stop();
    // Sem ninguém ouvindo, o Vitest tomaria o erro como falha do teste.
    const ignore = () => undefined;
    window.addEventListener('error', ignore);
    loose(errorFrom(OURS));
    window.removeEventListener('error', ignore);
    await settle();
    expect(received).not.toHaveBeenCalled();
  });
});
