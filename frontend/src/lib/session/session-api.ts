import { api } from '@/lib/api/client';
import type { PriceTable } from '@/lib/plan/plan-prices';

export type ClinicRole = 'OWNER' | 'RECEPTION' | 'PROFESSIONAL';
export type AccountTheme = 'LIGHT' | 'DARK';
export type PlatformRole = 'SUPER_ADMIN' | 'ATTENDANT';
export type PendingStep =
  'CHANGE_PASSWORD' | 'SETUP_TWO_FACTOR' | 'CHOOSE_CLINIC' | 'ACCEPT_LEGAL';

export interface SessionClinic {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  role: ClinicRole;
  isHolder: boolean;
  alsoAttends: boolean;
  lastAccessAt: string | null;
  /** Desde quando a pessoa está nela. */
  joinedAt: string;
}

/** Quem entrou, como a API conta. */
export interface SessionView {
  user: {
    id: string;
    name: string;
    email: string;
    /** Só os 11 números, com o DDD. */
    phone: string | null;
    platformRole: PlatformRole | null;
    theme: AccountTheme;
    /** `null` até a pessoa escolher: vale a largura da janela. */
    sidebarCollapsed: boolean | null;
    passwordChangedAt: string | null;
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

/** O que o link "não fui eu" desfaz: um acesso novo ou a troca do e-mail. */
export interface AccessPreview {
  kind: 'device' | 'email';
  browser: string | null;
  os: string | null;
  ip: string | null;
  createdAt: string;
  oldEmail: string | null;
  newEmail: string | null;
}

/** A chave nova do aplicativo, ainda sem valer. */
export interface TwoFactorSetup {
  secret: string;
  qrCodeDataUrl: string;
}

/** O que a tela do cadastro precisa antes de começar. */
export interface SignupOptions {
  prices: PriceTable;
  /** As versões em vigor dos três documentos. */
  legalVersionIds: string[];
  captchaRequired: boolean;
}

export interface SignupInput {
  name: string;
  email: string;
  password: string;
  clinicName: string;
  seats: number;
  acceptedVersionIds: string[];
  captchaToken?: string;
}

/** Um cadastro à espera do código. Igual para um e-mail que já tem conta. */
export interface PendingSignup {
  /** O comprovante que acompanha a confirmação. */
  ticket: string;
  email: string;
  attemptsLeft: number;
  resendInSeconds: number;
  /** Quantos códigos ainda cabem nesta hora. */
  sendsLeft: number;
}

export interface SignupConfirmed {
  session: SessionView;
  trialEndsAt: string;
}

/** As rotas do cadastro da clínica. */
export const signupApi = {
  options: () => api.get<SignupOptions>('/auth/signup'),
  start: (input: SignupInput) => api.post<PendingSignup>('/auth/signup', input),
  status: (ticket: string) =>
    api.post<PendingSignup>('/auth/signup/status', { ticket }),
  resend: (ticket: string) =>
    api.post<PendingSignup>('/auth/signup/resend', { ticket }),
  confirm: (ticket: string, code: string) =>
    api.post<SignupConfirmed>('/auth/signup/confirm', { ticket, code }),
  previewLink: (token: string) =>
    api.post<{ email: string; clinicName: string }>(
      '/auth/signup/link/preview',
      { token },
    ),
  confirmLink: (token: string, password: string) =>
    api.post<SignupConfirmed>('/auth/signup/link', { token, password }),
};

/** As rotas de entrada da API. */
export const authApi = {
  /** `opening`: a página acabou de abrir, e uma versão nova já pede o aceite. */
  session: (opening = false) =>
    api.get<SessionView>('/auth/session', {
      params: opening ? { opening: '1' } : undefined,
    }),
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
  changePassword: (
    currentPassword: string,
    newPassword: string,
    signOutOthers?: boolean,
  ) =>
    api.post('/auth/password/change', {
      currentPassword,
      newPassword,
      signOutOthers,
    }),
  /** Fora do primeiro acesso, a API pede a senha. */
  startTwoFactor: (password?: string) =>
    api.post<TwoFactorSetup>('/auth/two-factor/setup', { password }),
  enableTwoFactor: (code: string) =>
    api.post<{ recoveryCodes: string[] }>('/auth/two-factor/enable', { code }),
};
