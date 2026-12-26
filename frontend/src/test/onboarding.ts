import { http, HttpResponse } from 'msw';
import { apiUrl } from '@/lib/api/api-url';
import type { OnboardingView } from '@/lib/onboarding/onboarding-api';
import type { SessionView } from '@/lib/session/session-api';
import { clinicHours, clinicProfile } from './clinic-settings';
import { server } from './msw/server';
import { SESSIONS } from './sessions';

const suggestion = (
  key: string,
  name: string,
  durationMinutes: number,
  priceCents: number,
) => ({
  ...{ key, name, durationMinutes, priceCents, isOffered: true },
  showOnline: key !== 'retorno',
});

/** O passo a passo da Clínica Nova, no começo, menos o que o teste mudar. */
export const onboardingView = (
  changes: Partial<OnboardingView> = {},
): OnboardingView => ({
  step: 1,
  isCompleted: false,
  clinic: clinicProfile({
    ...{ name: 'Clínica Nova', slug: 'clinica-nova', type: null, logo: null },
    ...{ documentType: null, document: null },
    ...{ phone: null, postalCode: null, street: null },
    ...{ number: null, district: null, city: null, state: null },
  }),
  week: clinicHours().week,
  attending: {
    ...{ alsoAttends: false, displayName: 'Ana Lima' },
    ...{ specialty: null, color: '#1976D2' },
  },
  services: [],
  suggestions: {
    FACIAL_HARMONIZATION: [
      suggestion('avaliacao', 'Avaliação facial', 30, 15_000),
      suggestion('toxina', 'Toxina botulínica', 45, 120_000),
      suggestion('retorno', 'Retorno', 30, 0),
    ],
    FACIAL_AND_BODY: [suggestion('limpeza', 'Limpeza de pele', 60, 18_000)],
    BODY: [suggestion('drenagem', 'Drenagem linfática', 60, 14_000)],
    ...{ MICROPIGMENTATION: [], LASER_HAIR_REMOVAL: [], DERMATOLOGY: [] },
    OTHER: [],
  },
  seats: {
    ...{ total: 2, initial: 2, chosenAtSignup: true, others: [] },
    ...{ isTrial: true, monthlyCents: 10_280, seatMonthlyCents: 2290 },
  },
  invites: [],
  ...changes,
});

/** A sessão da titular da clínica nova, parada num passo. */
export const sessionAtStep = (onboardingStep: number | null): SessionView => ({
  ...SESSIONS.ana,
  clinics: SESSIONS.ana.clinics.map((clinic, index) =>
    index === 0 ? { ...clinic, name: 'Clínica Nova', onboardingStep } : clinic,
  ),
});

/** A API com o passo a passo e a sessão, que a tela lê de novo ao salvar. */
export const serveOnboarding = (view: OnboardingView) =>
  server.use(
    http.get(apiUrl('/onboarding'), () => HttpResponse.json(view)),
    http.get(apiUrl('/auth/session'), () =>
      HttpResponse.json(sessionAtStep(view.step)),
    ),
  );
