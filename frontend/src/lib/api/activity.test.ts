import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { server } from '@/test/msw/server';
import { IDLE_AFTER_MS } from './activity';
import { apiUrl } from './api-url';
import { api } from './client';

let idle: string | null;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  window.dispatchEvent(new Event('keydown'));
  server.use(
    http.get(apiUrl('/teste'), ({ request }) => {
      idle = request.headers.get('X-Idle');
      return HttpResponse.json({});
    }),
  );
});
afterEach(() => vi.useRealTimers());

it('um pedido sem ninguém mexendo há mais de 1 minuto não conta como uso', async () => {
  await api.get('/teste');
  expect(idle).toBeNull();
  vi.advanceTimersByTime(IDLE_AFTER_MS + 1);
  await api.get('/teste');
  expect(idle).toBe('1');
  window.dispatchEvent(new Event('pointerdown'));
  await api.get('/teste');
  expect(idle).toBeNull();
});
