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
  ...over,
});

function session(
  id: string,
  name: string,
  over: Partial<Omit<SessionView, 'user'>> & {
    platformRole?: SessionView['user']['platformRole'];
  } = {},
): SessionView {
  const { platformRole = null, ...rest } = over;
  const clinics = rest.clinics ?? [];
  return {
    user: { id, name, email: `${id}@exemplo.com`, platformRole },
    twoFactorEnabled: platformRole !== null,
    pending: null,
    tempPassword: null,
    activeClinicId: clinics[0]?.id ?? null,
    permissions: {},
    csrfToken: `csrf-${id}`,
    ...rest,
    clinics,
  };
}

/** Uma sessão por papel, com os nomes das telas, como a API as conta. */
export const SESSIONS = {
  ana: session('ana', 'Ana Lima', {
    clinics: [
      clinic({ isHolder: true, alsoAttends: true }),
      clinic({
        id: 'clinica-modelo-jardins',
        name: 'Clínica Modelo Jardins',
        isHolder: true,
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
