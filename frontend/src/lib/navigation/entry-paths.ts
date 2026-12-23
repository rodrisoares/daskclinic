import type { PendingStep } from '@/lib/session/session-api';

/** Os endereços das telas de entrada. */
export const ENTRY = {
  login: '/entrar',
  code: '/verificacao',
  forgotPassword: '/esqueci-a-senha',
  resetPassword: '/redefinir-senha',
  notMe: '/nao-fui-eu',
  signup: '/cadastro',
  confirmEmail: '/confirmar-email',
  changePassword: '/trocar-senha',
  setupTwoFactor: '/configurar-verificacao',
  chooseClinic: '/escolher-clinica',
  acceptLegal: '/aceitar-termos',
} as const;

/** A tela de cada passo que falta. */
export const PENDING_PATHS: Record<PendingStep, string> = {
  CHANGE_PASSWORD: ENTRY.changePassword,
  SETUP_TWO_FACTOR: ENTRY.setupTwoFactor,
  CHOOSE_CLINIC: ENTRY.chooseClinic,
  ACCEPT_LEGAL: ENTRY.acceptLegal,
};
