import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { apiUrl } from './api-url';
import { api } from './client';
import { listenToSession, setCsrfToken } from './session-link';

const onEnded = vi.fn();
const onStale = vi.fn();
let stop = () => {};

beforeEach(() => {
  stop = listenToSession({ onEnded, onStale });
});
afterEach(() => {
  stop();
  setCsrfToken('');
  vi.clearAllMocks();
});

/** A API com o acesso vencido até alguém renovar. */
function serveExpired(refresh: () => Response) {
  const state = { valid: false, refreshes: 0 };
  server.use(
    http.get(apiUrl('/dados'), () =>
      state.valid
        ? HttpResponse.json('ok')
        : apiErrorResponse(401, 'UNAUTHORIZED', 'x'),
    ),
    http.post(apiUrl('/auth/refresh'), () => {
      state.refreshes += 1;
      state.valid = true;
      return refresh();
    }),
  );
  return state;
}

describe('acesso vencido', () => {
  it('renova uma vez só, para todos os pedidos juntos, e repete cada um', async () => {
    const state = serveExpired(() => new HttpResponse(null, { status: 204 }));
    await expect(
      Promise.all([api.get('/dados'), api.get('/dados'), api.get('/dados')]),
    ).resolves.toEqual(['ok', 'ok', 'ok']);
    expect(state.refreshes).toBe(1);
    expect(onEnded).not.toHaveBeenCalled();
  });

  it('se outra aba renovou antes, só repete o pedido', async () => {
    serveExpired(() => apiErrorResponse(409, 'REFRESH_ROTATED', 'x'));
    await expect(api.get('/dados')).resolves.toBe('ok');
  });

  it('se não dá para renovar, a sessão terminou', async () => {
    server.use(
      http.get(apiUrl('/dados'), () =>
        apiErrorResponse(401, 'UNAUTHORIZED', 'x'),
      ),
      http.post(apiUrl('/auth/refresh'), () =>
        apiErrorResponse(401, 'SESSION_ENDED', 'x'),
      ),
    );
    await expect(api.get('/dados')).rejects.toMatchObject({
      code: 'SESSION_ENDED',
    });
    expect(onEnded).toHaveBeenCalledOnce();
  });

  it('uma queda na renovação não encerra a sessão', async () => {
    server.use(
      http.get(apiUrl('/dados'), () =>
        apiErrorResponse(401, 'UNAUTHORIZED', 'x'),
      ),
      http.post(apiUrl('/auth/refresh'), () => HttpResponse.error()),
    );
    await expect(api.get('/dados')).rejects.toBeDefined();
    expect(onEnded).not.toHaveBeenCalled();
  });
});

it.each(['CSRF_INVALID', 'CLINIC_REQUIRED'])(
  '%s confere a sessão de novo',
  async (code) => {
    server.use(
      http.get(apiUrl('/dados'), () => apiErrorResponse(403, code, 'x')),
    );
    await expect(api.get('/dados')).rejects.toBeDefined();
    expect(onStale).toHaveBeenCalledOnce();
  },
);

it('manda o token do CSRF só nas gravações', async () => {
  const seen: (string | null)[] = [];
  const answer = ({ request }: { request: Request }) => {
    seen.push(request.headers.get('X-CSRF-Token'));
    return HttpResponse.json('ok');
  };
  server.use(
    http.get(apiUrl('/dados'), answer),
    http.post(apiUrl('/dados'), answer),
  );
  setCsrfToken('abc');
  await api.get('/dados');
  await api.post('/dados', {});
  expect(seen).toEqual([null, 'abc']);
});
