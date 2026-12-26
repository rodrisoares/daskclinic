import type { PendingStep } from '@/lib/session/session-api';

/** O site de vendas, na raiz. */
export const SITE_PATH = '/';

/** Os endereços das telas de entrada. */
export const ENTRY = {
  login: '/entrar',
  code: '/verificacao',
  forgotPassword: '/esqueci-a-senha',
  resetPassword: '/redefinir-senha',
  notMe: '/nao-fui-eu',
  invite: '/convite',
  signup: '/cadastro',
  confirmEmail: '/confirmar-email',
  confirmNewEmail: '/confirmar-novo-email',
  changePassword: '/trocar-senha',
  setupTwoFactor: '/configurar-verificacao',
  chooseClinic: '/escolher-clinica',
  acceptLegal: '/aceitar-termos',
  clinicBlocked: '/clinica-bloqueada',
  onboarding: '/passo-a-passo',
} as const;

/** As vagas escolhidas no simulador do site, no endereço do cadastro. */
export const SEATS_PARAM = 'vagas';

export const signupPath = (seats?: number): string =>
  seats ? `${ENTRY.signup}?${SEATS_PARAM}=${seats}` : ENTRY.signup;

/** Os do acesso de suporte não têm tela de entrada: ficam na de dentro. */
export type EntryStep = Exclude<
  PendingStep,
  'SUPPORT_TIME_UP' | 'SUPPORT_ENDED'
>;

/** A tela de cada passo que falta. */
export const PENDING_PATHS: Record<EntryStep, string> = {
  CHANGE_PASSWORD: ENTRY.changePassword,
  SETUP_TWO_FACTOR: ENTRY.setupTwoFactor,
  CHOOSE_CLINIC: ENTRY.chooseClinic,
  ACCEPT_LEGAL: ENTRY.acceptLegal,
  CLINIC_BLOCKED: ENTRY.clinicBlocked,
};
