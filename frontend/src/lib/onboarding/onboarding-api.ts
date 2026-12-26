import { api } from '@/lib/api/client';
import type {
  ClinicProfile,
  ClinicProfileChanges,
  WeekDay,
} from '@/lib/clinic-settings/clinic-settings-api';
import type { ClinicType } from '@/lib/platform/clinics-api';
import type { ClinicRole } from '@/lib/session/session-api';

export interface Suggestion {
  /** Diz qual é, mesmo que a pessoa mude o nome. */
  key: string;
  name: string;
  durationMinutes: number;
  priceCents: number;
  /** Já vem marcada. */
  isOffered: boolean;
  /** Aparece no link: todos, menos os retornos. */
  showOnline: boolean;
}

export interface OnboardingSeats {
  total: number;
  /** A quantidade antes da primeira mudança. */
  initial: number;
  chosenAtSignup: boolean;
  /** Quem ocupa uma vaga, fora quem está na tela. */
  others: string[];
  isTrial: boolean;
  /** O plano hoje e cada vaga a mais, por mês. O suporte pode não ver. */
  monthlyCents: number | null;
  seatMonthlyCents: number | null;
}

export interface OnboardingAttending {
  alsoAttends: boolean;
  displayName: string;
  specialty: string | null;
  color: string;
}

/** O passo a passo inteiro. Toda gravação devolve a versão nova dele. */
export interface OnboardingView {
  /** O primeiro passo que falta, de 1 a 7. */
  step: number;
  isCompleted: boolean;
  clinic: ClinicProfile;
  week: WeekDay[];
  attending: OnboardingAttending;
  services: {
    id: string;
    name: string;
    durationMinutes: number;
    priceCents: number;
    isActive: boolean;
    /** Aparece no link quando está marcado. */
    showOnline: boolean;
  }[];
  suggestions: Record<ClinicType, Suggestion[]>;
  seats: OnboardingSeats;
  invites: { id: string; name: string; email: string; role: ClinicRole }[];
}

export interface OnboardingServiceInput {
  id?: string;
  suggestion?: string;
  name: string;
  durationMinutes: number;
  priceCents: number;
  isOffered: boolean;
}

export interface OnboardingPersonInput {
  name: string;
  email: string;
  role: ClinicRole;
}

const ROOT = '/onboarding';

export const onboardingKey = (clinicId: string) => ['onboarding', clinicId];

/** As rotas do passo a passo inicial. Só para quem é titular. */
export const onboardingApi = {
  view: (signal?: AbortSignal) => api.get<OnboardingView>(ROOT, { signal }),
  saveType: (type: ClinicType) =>
    api.put<OnboardingView>(`${ROOT}/type`, { type }),
  saveClinic: (changes: ClinicProfileChanges) =>
    api.put<OnboardingView>(`${ROOT}/clinic`, changes),
  saveHours: (week: WeekDay[]) =>
    api.put<OnboardingView>(`${ROOT}/hours`, { week }),
  saveAttending: (
    attending: OnboardingAttending | Pick<OnboardingAttending, 'alsoAttends'>,
  ) => api.put<OnboardingView>(`${ROOT}/attending`, attending),
  saveServices: (services: OnboardingServiceInput[]) =>
    api.put<OnboardingView>(`${ROOT}/services`, { services }),
  invite: (people: OnboardingPersonInput[]) =>
    api.post<OnboardingView>(`${ROOT}/invites`, { people }),
  skipInvites: () => api.post<OnboardingView>(`${ROOT}/skip-invites`),
  complete: () => api.post<OnboardingView>(`${ROOT}/complete`),
};
