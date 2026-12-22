import { HttpResponse } from 'msw';

/** Uma recusa no formato comum da API. */
export function apiErrorResponse(
  status: number,
  code: string,
  message: string,
  details: unknown = null,
) {
  return HttpResponse.json(
    {
      error: { code, message, details },
      statusCode: status,
      path: '/api/teste',
      timestamp: '2026-12-21T12:00:00.000Z',
      requestId: 'pedido-de-teste',
    },
    { status, headers: { 'X-Request-Id': 'pedido-de-teste' } },
  );
}
