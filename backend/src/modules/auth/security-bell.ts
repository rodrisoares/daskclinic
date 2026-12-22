import { parseUserAgent } from '../../common/utils/user-agent';
import type { ClientInfo } from './auth-types';
import type { SecurityNotice } from './security-emails';

export type BellNotice = SecurityNotice | 'new-device' | 'email-changed';

/** "pelo Chrome no Windows". A versão do sistema não ajuda a reconhecer. */
function accessedBy(userAgent: string): string {
  const { browser, os } = parseUserAgent(userAgent);
  const system = os?.replace(/^Windows .*/, 'Windows');
  if (!browser) return 'por um aparelho desconhecido';
  return `pelo ${browser}${system ? ` no ${system}` : ''}`;
}

const TEXTS: Record<BellNotice, (when: string, client: ClientInfo) => string> =
  {
    'new-device': (when, { userAgent }) =>
      `Novo acesso ${accessedBy(userAgent)}, em ${when}.`,
    'email-changed': (when) => `Seu e-mail de acesso foi trocado em ${when}.`,
    'password-changed': (when) => `Sua senha foi trocada em ${when}.`,
    'two-factor-enabled': (when) =>
      `A verificação em duas etapas foi ativada em ${when}.`,
    'two-factor-disabled': (when) =>
      `A verificação em duas etapas foi desligada em ${when}.`,
    'two-factor-recovery-codes': (when) =>
      `Os códigos de recuperação foram trocados em ${when}.`,
    'two-factor-recovery-code-used': (when) =>
      `Um código de recuperação foi usado para entrar em ${when}.`,
    'login-attempts': (when) =>
      `Várias tentativas de entrar na sua conta com a senha errada, em ${when}.`,
    'two-factor-attempts': (when) =>
      `Alguém acertou a sua senha e errou o código várias vezes, em ${when}.`,
    'confirmation-attempts': (when) =>
      `Encerramos uma sessão depois de 5 confirmações erradas, em ${when}.`,
  };

/** O texto do aviso no sino, com a data e a hora no fuso de quem lê. */
export const securityBellText = (
  notice: BellNotice,
  client: ClientInfo,
  when: string,
): string => TEXTS[notice](when, client);
