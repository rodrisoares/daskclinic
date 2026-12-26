import { api } from '@/lib/api/client';
import type {
  AccountTheme,
  ListView,
  PatientsView,
  SessionView,
} from '@/lib/session/session-api';

/** O que a pessoa escolhe para ela, em todos os aparelhos. */
export interface AccountPreferences {
  theme: AccountTheme;
  sidebarCollapsed: boolean;
  /** Como a lista de usuários abre. */
  teamView: ListView;
  /** Como a lista de serviços abre. */
  servicesView: ListView;
  /** Como a lista de pacientes abre. */
  patientsView: PatientsView;
  /** Como a lista de clínicas da plataforma abre. */
  clinicsView: ListView;
}

/** Uma troca de e-mail que espera o código do endereço novo. */
export interface EmailChange {
  newEmail: string;
  expiresAt: string;
  /** Com 0, só pedindo outro código. */
  attemptsLeft: number;
  /** Com 0, já dá para pedir. */
  resendInSeconds: number;
  /** Quantos códigos ainda dá para pedir nesta hora. */
  sendsLeft: number;
}

export interface PendingEmailChange {
  pending: EmailChange | null;
}

/** Um aparelho em que a conta está aberta. */
export interface AccountSession {
  id: string;
  current: boolean;
  browser: string | null;
  os: string | null;
  /** "Desktop", "Mobile" ou "Tablet". */
  device: string | null;
  ip: string | null;
  createdAt: string;
  lastActivityAt: string;
}

export interface TwoFactorStatus {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesLeft: number;
  recoveryCodesGeneratedAt: string | null;
}

/** A senha e um código, para o que enfraquece a proteção da conta. */
export interface TwoFactorProof {
  password: string;
  code: string;
}

export const EMAIL_CHANGE_KEY = ['account', 'email-change'];
export const SESSIONS_KEY = ['account', 'sessions'];
export const TWO_FACTOR_KEY = ['account', 'two-factor'];

/** As rotas da conta de quem está no sistema. */
export const accountApi = {
  /** Só o que mudou, para não desfazer o que outro aparelho salvou. */
  saveProfile: (profile: { name?: string; phone?: string | null }) =>
    api.patch<SessionView>('/account/profile', profile),
  sendPhoto: (photo: Blob) =>
    api.sendImage<SessionView>('/account/photo', photo),
  removePhoto: () => api.delete<SessionView>('/account/photo'),
  savePreferences: (preferences: Partial<AccountPreferences>) =>
    api.patch('/account/preferences', preferences),

  emailChange: (signal?: AbortSignal) =>
    api.get<PendingEmailChange>('/account/email-change', { signal }),
  startEmailChange: (newEmail: string, password: string) =>
    api.post<PendingEmailChange>('/account/email-change', {
      newEmail,
      password,
    }),
  resendEmailCode: () =>
    api.post<PendingEmailChange>('/account/email-change/resend'),
  confirmEmailChange: (code: string) =>
    api.post<SessionView>('/account/email-change/confirm', { code }),
  cancelEmailChange: () => api.delete('/account/email-change'),

  sessions: (signal?: AbortSignal) =>
    api.get<AccountSession[]>('/auth/sessions', { signal }),
  endSession: (id: string) =>
    api.delete(`/auth/sessions/${encodeURIComponent(id)}`),
  endOtherSessions: () => api.delete<{ ended: number }>('/auth/sessions'),

  twoFactor: (signal?: AbortSignal) =>
    api.get<TwoFactorStatus>('/auth/two-factor', { signal }),
  disableTwoFactor: (proof: TwoFactorProof) =>
    api.post('/auth/two-factor/disable', proof),
  newRecoveryCodes: (proof: TwoFactorProof) =>
    api.post<{ recoveryCodes: string[] }>(
      '/auth/two-factor/recovery-codes',
      proof,
    ),
};
