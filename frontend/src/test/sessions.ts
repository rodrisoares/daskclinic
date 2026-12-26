import type { SessionClinic, SessionView } from '@/lib/session/session-api';

const clinic = (over: Partial<SessionClinic> = {}): SessionClinic => ({
  id: 'clinica-modelo',
  name: 'Clínica Modelo',
  slug: 'clinica-modelo',
  timezone: 'America/Sao_Paulo',
  role: 'OWNER',
  isHolder: false,
  alsoAttends: false,
  lastAccessAt: null,
  joinedAt: '2026-03-02T15:00:00.000Z',
  twoFactorRequiredSince: null,
  situation: 'ACTIVE',
  onboardingStep: null,
  ...over,
});

function session(
  id: string,
  name: string,
  over: Partial<Omit<SessionView, 'user'>> & {
    platformRole?: SessionView['user']['platformRole'];
    user?: Partial<SessionView['user']>;
  } = {},
): SessionView {
  const { platformRole = null, user, ...rest } = over;
  const clinics = rest.clinics ?? [];
  return {
    user: {
      id,
      name,
      email: `${id}@exemplo.com`,
      phone: null,
      platformRole,
      theme: 'LIGHT',
      sidebarCollapsed: null,
      teamView: 'CARDS',
      servicesView: 'CARDS',
      patientsView: 'TABLE',
      clinicsView: 'CARDS',
      passwordChangedAt: null,
      photoVersion: null,
      ...user,
    },
    twoFactorEnabled: platformRole !== null,
    pending: null,
    setupNeedsPassword: false,
    tempPassword: null,
    blocked: null,
    activeClinicId: clinics[0]?.id ?? null,
    permissions: {},
    support: null,
    supportEnded: null,
    csrfToken: `csrf-${id}`,
    ...rest,
    clinics,
  };
}

/** Uma sessão por papel, com os nomes das telas, como a API as conta. */
export const SESSIONS = {
  ana: session('ana', 'Ana Lima', {
    user: {
      phone: '11984027716',
      passwordChangedAt: '2026-11-14T15:00:00.000Z',
    },
    clinics: [
      clinic({ isHolder: true, alsoAttends: true }),
      clinic({
        id: 'clinica-modelo-jardins',
        name: 'Clínica Modelo Jardins',
        isHolder: true,
        joinedAt: '2026-12-04T15:00:00.000Z',
      }),
    ],
  }),
  fernanda: session('fernanda', 'Fernanda Lopes', {
    clinics: [clinic({ role: 'RECEPTION' })],
  }),
  carla: session('carla', 'Carla Souza', {
    clinics: [clinic({ role: 'PROFESSIONAL' })],
  }),
  bruno: session('bruno', 'Bruno Teixeira', { platformRole: 'SUPER_ADMIN' }),
  julia: session('julia', 'Júlia Ramos', { platformRole: 'ATTENDANT' }),
} satisfies Record<string, SessionView>;

export type SessionName = keyof typeof SESSIONS;
