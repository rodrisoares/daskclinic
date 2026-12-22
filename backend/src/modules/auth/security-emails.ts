import { parseUserAgent } from '../../common/utils/user-agent';
import { authConfig } from '../../config/auth-config';
import type { EmailToSend } from '../email/email.service';
import type { ClientInfo } from './auth-types';

/** As telas do front que os e-mails abrem. */
const FORGOT_PATH = '/esqueci-a-senha';
const RESET_PATH = '/redefinir-senha';
const NOT_ME_PATH = '/nao-fui-eu';

const url = (path: string) => `${authConfig().appUrl}${path}`;

function facts({ userAgent, ip }: ClientInfo): [string, string][] {
  const { browser, os } = parseUserAgent(userAgent);
  const when = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date());
  return [
    ['Quando', `${when} (horário de Brasília)`],
    ['Aparelho', [browser, os].filter(Boolean).join(' no ') || 'desconhecido'],
    ['Endereço (IP)', ip],
  ];
}

type Notice = Omit<EmailToSend['content'], 'facts'>;
const newPassword = () => ({
  label: 'Criar uma senha nova',
  url: url(FORGOT_PATH),
});
const NOT_YOU =
  'Se foi você, não é preciso fazer nada. Se não foi, crie uma senha nova agora: isso encerra todas as sessões abertas.';

/** O link vai depois do `#`, que o navegador não manda a servidor nenhum. */
export function passwordResetEmail(to: string, token: string): EmailToSend {
  return {
    to,
    template: 'password-reset',
    content: {
      subject: 'Crie uma senha nova na DaskClinic',
      headline: 'Crie uma senha nova',
      paragraphs: [
        'Recebemos um pedido para criar uma senha nova para a sua conta.',
        'O link vale 1 hora e funciona uma vez só.',
      ],
      button: {
        label: 'Criar a senha nova',
        url: `${url(RESET_PATH)}#token=${token}`,
      },
      footnote:
        'Se não foi você, ignore este e-mail: a sua senha continua a mesma.',
    },
  };
}

/** O único aviso com o "não fui eu": o link também vai depois do `#`. */
export function newDeviceEmail(
  to: string,
  client: ClientInfo,
  token: string,
): EmailToSend {
  return {
    to,
    template: 'new-device',
    content: {
      subject: 'Novo acesso à sua conta da DaskClinic',
      headline: 'Novo acesso à sua conta',
      paragraphs: [
        'Sua conta foi aberta num navegador que ainda não conhecíamos. Se foi você, não é preciso fazer nada.',
        'Se não foi, clique em "Não fui eu": encerramos todas as sessões, bloqueamos a senha atual e você cria uma nova. O link vale 24 horas e funciona uma vez só.',
      ],
      button: {
        label: 'Não fui eu',
        url: `${url(NOT_ME_PATH)}#token=${token}`,
      },
      facts: facts(client),
    },
  };
}

const NOTICES = {
  'password-changed': () => ({
    subject: 'A sua senha da DaskClinic foi alterada',
    headline: 'A sua senha foi alterada',
    paragraphs: ['A senha da sua conta acabou de ser trocada.', NOT_YOU],
    button: newPassword(),
  }),
  'login-attempts': () => ({
    subject: 'Tentativas de entrar na sua conta da DaskClinic',
    headline: 'Alguém está tentando entrar na sua conta',
    paragraphs: [
      'Houve várias tentativas de entrar na sua conta com a senha errada na última hora.',
      'A sua senha continua a mesma. Por precaução, você pode trocá-la.',
    ],
    button: newPassword(),
  }),
  'two-factor-attempts': () => ({
    subject: 'Alguém usou a sua senha da DaskClinic',
    headline: 'A senha estava certa, mas o código não',
    paragraphs: [
      'Alguém digitou a senha certa da sua conta e errou várias vezes o código da verificação em duas etapas. A entrada não foi liberada.',
      NOT_YOU,
    ],
    button: newPassword(),
  }),
  'confirmation-attempts': () => ({
    subject: 'Uma sessão da sua conta da DaskClinic foi encerrada',
    headline: 'Encerramos uma sessão por segurança',
    paragraphs: [
      'Numa sessão aberta da sua conta, a confirmação por senha ou código foi errada 5 vezes seguidas. Por segurança, encerramos essa sessão.',
      NOT_YOU,
    ],
    button: newPassword(),
  }),
  'two-factor-enabled': () => ({
    subject: 'Verificação em duas etapas ativada na DaskClinic',
    headline: 'A verificação em duas etapas foi ativada',
    paragraphs: [
      'A partir de agora, entrar na sua conta pede também o código do aplicativo autenticador. Guarde os códigos de recuperação num lugar seguro.',
      NOT_YOU,
    ],
    button: newPassword(),
  }),
  'two-factor-disabled': () => ({
    subject: 'Verificação em duas etapas desligada na DaskClinic',
    headline: 'A verificação em duas etapas foi desligada',
    paragraphs: ['A sua conta voltou a pedir só a senha para entrar.', NOT_YOU],
    button: newPassword(),
  }),
  'two-factor-recovery-codes': () => ({
    subject: 'Novos códigos de recuperação da DaskClinic',
    headline: 'Os códigos de recuperação foram trocados',
    paragraphs: [
      'Foram gerados 10 códigos de recuperação novos. Os anteriores não valem mais.',
      NOT_YOU,
    ],
    button: newPassword(),
  }),
  'two-factor-recovery-code-used': () => ({
    subject: 'Um código de recuperação da DaskClinic foi usado',
    headline: 'Um código de recuperação foi usado',
    paragraphs: [
      'Um dos seus códigos de recuperação foi usado na sua conta, no lugar do código do aplicativo. Ele não vale mais.',
      NOT_YOU,
    ],
    button: newPassword(),
  }),
} satisfies Record<string, () => Notice>;

export type SecurityNotice = keyof typeof NOTICES;
export const SECURITY_NOTICES = Object.keys(NOTICES) as SecurityNotice[];

/** Os avisos de segurança, que não têm como desligar. */
export function securityEmail(
  notice: SecurityNotice,
  to: string,
  client: ClientInfo,
): EmailToSend {
  return {
    to,
    template: notice,
    content: { ...NOTICES[notice](), facts: facts(client) },
  };
}
