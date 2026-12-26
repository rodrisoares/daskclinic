import { api } from '@/lib/api/client';
import type { PriceTable } from '@/lib/plan/plan-prices';

export type ClinicRole = 'OWNER' | 'RECEPTION' | 'PROFESSIONAL';
export type AccountTheme = 'LIGHT' | 'DARK';
/** Como uma lista abre: em cartões ou na tabela. */
export type ListView = 'CARDS' | 'TABLE';
/** A lista de pacientes: a tabela, ou a lista com a prévia ao lado. */
export type PatientsView = 'TABLE' | 'PREVIEW';
export type PlatformRole = 'SUPER_ADMIN' | 'ATTENDANT';
export type PendingStep =
  | 'CHANGE_PASSWORD'
  | 'SETUP_TWO_FACTOR'
  | 'CHOOSE_CLINIC'
  | 'CLINIC_BLOCKED'
  | 'ACCEPT_LEGAL'
  /** O tempo do acesso de suporte acabou: renovar ou encerrar. */
  | 'SUPPORT_TIME_UP'
  /** O acesso de suporte terminou, e a tela ainda não disse que sabe. */
  | 'SUPPORT_ENDED';

/** O acesso de suporte em andamento. Os prazos vêm em segundos. */
export interface SupportView {
  accessId: string;
  clinicId: string;
  staffName: string;
  staffRole: PlatformRole;
  reason: string;
  /** Desde que o acesso começou. */
  usedSeconds: number;
  /** Com 0, o tempo acabou. */
  secondsLeft: number;
  /** Até quando dá para renovar. */
  renewSecondsLeft: number;
  /** Com 0, é só leitura. */
  unlockedSecondsLeft: number;
  /** As alterações já foram liberadas neste acesso. */
  wasUnlocked: boolean;
  /** Bloqueada, cancelada ou em somente leitura, a clínica não se altera. */
  canUnlock: boolean;
}

/** O acesso de suporte que terminou sem um clique em "Encerrar". */
export interface SupportEnded {
  clinicId: string;
  clinicName: string;
  viewedAsName: string;
  because: 'MANUAL' | 'EXPIRED' | 'MEMBER_GONE' | 'REPLACED' | 'SESSION_ENDED';
}

/** A situação da assinatura da clínica, ou o bloqueio, que vale mais. */
export type ClinicSituation =
  'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'READ_ONLY' | 'CANCELED' | 'BLOCKED';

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
  /** Desde quando ela exige o 2FA do papel da pessoa. */
  twoFactorRequiredSince: string | null;
  situation: ClinicSituation;
  /** O passo em que o passo a passo inicial parou, só para quem o faz. */
  onboardingStep: number | null;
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
    teamView: ListView;
    servicesView: ListView;
    patientsView: PatientsView;
    /** Só a equipe da plataforma usa. */
    clinicsView: ListView;
    passwordChangedAt: string | null;
    /** Muda a cada troca da foto. `null`: sem foto. */
    photoVersion: string | null;
  };
  twoFactorEnabled: boolean;
  /** O passo que falta antes de usar o sistema. */
  pending: PendingStep | null;
  /** Falta o 2FA, e a página foi aberta de novo: a API pede a senha. */
  setupNeedsPassword: boolean;
  tempPassword: { expiresAt: string | null; setByName: string | null } | null;
  /** Só com a clínica aberta bloqueada. */
  blocked: { since: string; holderName: string | null } | null;
  clinics: SessionClinic[];
  activeClinicId: string | null;
  permissions: Record<string, string> | null;
  /** O acesso de suporte: o resto da sessão é o da pessoa vista. */
  support: SupportView | null;
  supportEnded: SupportEnded | null;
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

/**
 * O que o link "não fui eu" desfaz: um acesso novo, a troca do e-mail ou o
 * pedido dela, feito por um dono da clínica ou pelo suporte e ainda sem valer.
 */
export interface AccessPreview {
  kind: 'device' | 'email' | 'email-request';
  browser: string | null;
  os: string | null;
  ip: string | null;
  createdAt: string;
  oldEmail: string | null;
  newEmail: string | null;
  /** Quem pediu a troca, no `email-request`. */
  requestedBy: {
    name: string;
    /** Vazio quando foi a equipe da DaskClinic, no suporte. */
    clinicName: string | null;
  } | null;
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

/** O convite do link, antes de a pessoa responder. */
export interface InvitePreview {
  clinicName: string;
  inviterName: string;
  role: ClinicRole;
  alsoAttends: boolean;
  name: string;
  email: string;
  sentAt: string;
  expiresAt: string;
  isExpired: boolean;
  hasRequestedNew: boolean;
  /** A clínica está parada: dá para recusar, mas não para aceitar. */
  isClinicLocked: boolean;
  /** Já há uma conta com este e-mail. */
  hasAccount: boolean;
  /** A equipe da DaskClinic criou a clínica, e quem aceita é titular dela. */
  becomesHolder: boolean;
  /** As versões em vigor dos Termos e da Política, e do Contrato para titulares. */
  legalVersionIds: string[];
}

interface InviteAnswer {
  token: string;
  acceptedVersionIds: string[];
}

/** As rotas do convite, para quem recebeu o link. */
export const inviteApi = {
  preview: (token: string) =>
    api.post<InvitePreview>('/auth/invite/preview', { token }),
  accept: (input: InviteAnswer & { name: string; password: string }) =>
    api.post<LoginResponse>('/auth/invite/accept', input),
  acceptWithAccount: (
    input: InviteAnswer & { password: string; captchaToken?: string },
  ) => api.post<LoginResponse>('/auth/invite/accept-with-account', input),
  acceptWithCode: (input: InviteAnswer & { ticket: string; code: string }) =>
    api.post<LoginResponse>('/auth/invite/accept-with-code', input),
  decline: (token: string) => api.post('/auth/invite/decline', { token }),
  requestNew: (token: string) =>
    api.post('/auth/invite/request-new', { token }),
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
  /**
   * Encerra tudo, bloqueia a senha e devolve o link para criar outra. Sem o
   * link, só o pedido da troca de e-mail foi cancelado.
   */
  confirmNotMe: (token: string) =>
    api.post<{ resetToken: string | null }>('/auth/password/not-me', { token }),
  /** O e-mail novo que o suporte pôs na conta, antes de confirmar. */
  previewEmailConfirm: (token: string) =>
    api.post<{ newEmail: string }>('/auth/email-confirm/preview', { token }),
  confirmNewEmail: (token: string) =>
    api.post('/auth/email-confirm', { token }),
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
  /** Só logo depois do login a API não pede a senha. */
  startTwoFactor: (password?: string) =>
    api.post<TwoFactorSetup>('/auth/two-factor/setup', { password }),
  enableTwoFactor: (code: string) =>
    api.post<{ recoveryCodes: string[] }>('/auth/two-factor/enable', { code }),
};
