import { http, HttpResponse } from 'msw';
import { apiUrl } from '@/lib/api/api-url';
import { server } from './msw/server';

/** Responde a uma ação e guarda o que foi pedido. */
export function recordCalls() {
  const calls: { path: string; body: unknown }[] = [];
  return {
    calls,
    answer: (
      method: 'post' | 'patch' | 'put' | 'delete',
      path: string,
      reply: () => object | Response,
    ) => {
      server.use(
        http[method](apiUrl(path), async ({ request }) => {
          const text = await request.text();
          calls.push({ path, body: text ? JSON.parse(text) : null });
          const next = reply();
          return next instanceof Response ? next : HttpResponse.json(next);
        }),
      );
    },
  };
}
