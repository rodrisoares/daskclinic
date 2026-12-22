import { api } from '@/lib/api/client';

export type ClinicRole = 'OWNER' | 'RECEPTION' | 'PROFESSIONAL';
export type PlatformRole = 'SUPER_ADMIN' | 'ATTENDANT';
export type PendingStep =
  'CHANGE_PASSWORD' | 'SETUP_TWO_FACTOR' | 'CHOOSE_CLINIC';

export interface SessionClinic {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  role: ClinicRole;
  isHolder: boolean;
  alsoAttends: boolean;
  lastAccessAt: string | null;
}

/** Quem entrou, como a API conta. */
export interface SessionView {
  user: {
    id: string;
    name: string;
    email: string;
    platformRole: PlatformRole | null;
  };
  twoFactorEnabled: boolean;
  /** O passo que falta antes de usar o sistema. */
  pending: PendingStep | null;
  tempPassword: { expiresAt: string | null; setByName: string | null } | null;
  clinics: SessionClinic[];
  activeClinicId: string | null;
  permissions: Record<string, string> | null;
  csrfToken: string;
}

export type LoginResponse =
  | { status: 'SIGNED_IN'; session: SessionView }
  | { status: 'TWO_FACTOR'; ticket: string; expiresInSeconds: number };

export interface LoginInput {
  email: string;
  password: string;
  rememberMe: boolean;
  captchaToken?: string;
}

export interface AccessPreview {
  browser: string | null;
  os: string | null;
  ip: string | null;
  createdAt: string;
}

/** As rotas de entrada da API. */
export const authApi = {
  session: () => api.get<SessionView>('/auth/session'),
  login: (input: LoginInput) => api.post<LoginResponse>('/auth/login', input),
  loginCode: (ticket: string, code: string) =>
    api.post<LoginResponse>('/auth/login/code', { ticket, code }),
  logout: () => api.post('/auth/logout'),
  selectClinic: (clinicId: string) =>
    api.post<SessionView>('/auth/clinic', { clinicId }),
  forgotPassword: (email: string) =>
    api.post<{ retryInSeconds: number; requestsLeft: number }>(
      '/auth/password/forgot',
      { email },
    ),
  previewReset: (token: string) =>
    api.post<{ email: string }>('/auth/password/reset/preview', { token }),
  resetPassword: (token: string, newPassword: string) =>
    api.post('/auth/password/reset', { token, newPassword }),
  /** O acesso do link "não fui eu", para a pessoa reconhecer. */
  previewNotMe: (token: string) =>
    api.post<AccessPreview>('/auth/password/not-me/preview', { token }),
  /** Encerra tudo, bloqueia a senha e devolve o link para criar outra. */
  confirmNotMe: (token: string) =>
    api.post<{ resetToken: string }>('/auth/password/not-me', { token }),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post('/auth/password/change', { currentPassword, newPassword }),
  startTwoFactor: () =>
    api.post<{ secret: string; qrCodeDataUrl: string }>(
      '/auth/two-factor/setup',
      {},
    ),
  enableTwoFactor: (code: string) =>
    api.post<{ recoveryCodes: string[] }>('/auth/two-factor/enable', { code }),
};
