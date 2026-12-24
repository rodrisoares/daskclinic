import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { apiUrl } from '@/lib/api/api-url';
import { EMPTY_BELL } from '../notifications';
import { SESSIONS } from '../sessions';

/** Os preços do site e do cadastro. */
export const PRICES = {
  baseMonthlyCents: 7990,
  seatMonthlyCents: 2290,
  semiannualDiscountPct: 10,
  annualDiscountPct: 25,
};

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
    apiUrl('/auth/logout'),
    () => new HttpResponse(null, { status: 204 }),
  ),
  http.get(apiUrl('/notifications/bell'), () => HttpResponse.json(EMPTY_BELL)),
  // "Agora na plataforma", no topo do painel.
  http.get(apiUrl('/platform/support-access'), () => HttpResponse.json([])),
  http.get(apiUrl('/prices'), () => HttpResponse.json(PRICES)),
  // Só a Ana tem mais de uma clínica.
  http.post(apiUrl('/auth/clinic'), async ({ request }) => {
    const { clinicId } = (await request.json()) as { clinicId: string };
    return HttpResponse.json({ ...SESSIONS.ana, activeClinicId: clinicId });
  }),
  http.post(
    apiUrl('/client-errors'),
    () => new HttpResponse(null, { status: 204 }),
  ),
);
