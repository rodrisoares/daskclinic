import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { apiUrl } from '@/lib/api/api-url';

/**
 * A API dos testes. Aqui ficam só as respostas que servem a qualquer teste; as
 * de uma tela entram no teste dela, com `server.use(...)`.
 */
export const server = setupServer(
  http.get(apiUrl('/ping'), () =>
    HttpResponse.json({
      ok: true,
      db: 'up',
      timestamp: '2026-12-21T12:00:00.000Z',
    }),
  ),
  http.post(
    apiUrl('/client-errors'),
    () => new HttpResponse(null, { status: 204 }),
  ),
);
