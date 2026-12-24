import { api } from '@/lib/api/client';
import type { ClinicRole, SessionView } from '@/lib/session/session-api';

export interface ViewedPerson {
  name: string;
  role: ClinicRole;
  isHolder: boolean;
}

/** Um acesso de suporte em andamento, em qualquer clínica. */
export interface OngoingAccess {
  id: string;
  staffName: string;
  isMine: boolean;
  clinicId: string;
  clinicName: string;
  viewed: ViewedPerson;
  startedAt: string;
  secondsLeft: number;
  isUnlocked: boolean;
  reason: string;
}

export interface PastAccess {
  id: string;
  staffName: string;
  startedAt: string;
  /** Vazio: ainda em andamento. */
  minutes: number | null;
  /** Na ordem em que foram vistas. */
  viewed: ViewedPerson[];
  wasUnlocked: boolean;
  reason: string;
}

export interface AccessHistory {
  items: PastAccess[];
  total: number;
}

/** Quem dá para ver na clínica do acesso em andamento. */
export interface SupportPerson extends ViewedPerson {
  id: string;
  lastAccessAt: string | null;
  isViewed: boolean;
}

export type StartInput = {
  memberId: string;
  reason: string;
  /** Encerra o que ficou aberto em outro aparelho. */
  endOther?: boolean;
} & ({ password: string } | { code: string });

export const ONGOING_KEY = ['platform', 'support-access'];
export const accessHistoryKey = (clinicId: string) => [
  ...['platform', 'clinic', clinicId, 'support-access'],
];
export const SUPPORT_PEOPLE_KEY = ['support-people'];

const ofClinic = (clinicId: string) =>
  `/platform/clinics/${encodeURIComponent(clinicId)}/support-access`;

/** O "ver como". Cada ação devolve a sessão como ficou. */
export const supportApi = {
  ongoing: (signal?: AbortSignal) =>
    api.get<OngoingAccess[]>('/platform/support-access', { signal }),
  history: (clinicId: string, limit: number, signal?: AbortSignal) =>
    api.get<AccessHistory>(ofClinic(clinicId), { params: { limit }, signal }),
  start: (clinicId: string, input: StartInput) =>
    api.post<SessionView>(ofClinic(clinicId), input),
  people: (signal?: AbortSignal) =>
    api.get<SupportPerson[]>('/support-access/people', { signal }),
  unlock: (password: string) =>
    api.post<SessionView>('/support-access/unlock', { password }),
  lock: () => api.post<SessionView>('/support-access/lock'),
  switchTo: (memberId: string) =>
    api.post<SessionView>('/support-access/switch', { memberId }),
  renew: () => api.post<SessionView>('/support-access/renew'),
  end: () => api.post<SessionView>('/support-access/end'),
};
