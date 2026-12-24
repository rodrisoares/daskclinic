import { ofClinic } from '../../common/utils/clinic-text';
import { parseUserAgent } from '../../common/utils/user-agent';
import { authConfig } from '../../config/auth-config';
import type { EmailToSend } from '../email/email.service';
import type { ClientInfo } from './auth-types';

/** As telas do front que os e-mails abrem. */
const FORGOT_PATH = '/esqueci-a-senha';
const RESET_PATH = '/redefinir-senha';
const NOT_ME_PATH = '/nao-fui-eu';
const CONFIRM_EMAIL_PATH = '/confirmar-novo-email';
export const PROFILE_PATH = '/app/meu-perfil';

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

/** O código vai só no corpo: o assunto fica guardado no registro. */
export function emailChangeCodeEmail(
  to: string,
  code: string,
  /** Pedida pela clínica: a pessoa ainda não está na tela do código. */
  withLink = false,
): EmailToSend {
  return {
    to,
    template: 'email-change-code',
    content: {
      subject: 'Confirme o seu e-mail novo na DaskClinic',
      headline: 'Confirme o seu e-mail novo',
      paragraphs: [
        'Para passar a entrar na DaskClinic com este e-mail, digite este código no Meu perfil:',
        code,
        'O código vale 15 minutos, com 5 tentativas.',
      ],
      ...(withLink && {
        button: { label: 'Abrir o Meu perfil', url: url(PROFILE_PATH) },
      }),
      footnote: 'Se não foi você, ignore este e-mail: nada muda sem o código.',
    },
  };
}

/** A troca pedida pelo suporte: basta o clique, sem entrar na conta. */
export function emailChangeLinkEmail(to: string, token: string): EmailToSend {
  return {
    to,
    template: 'email-change-link',
    content: {
      subject: 'Confirme o seu e-mail novo na DaskClinic',
      headline: 'Confirme o seu e-mail novo',
      paragraphs: [
        'A equipe da DaskClinic, a pedido seu, vai trocar o e-mail de acesso da sua conta para este. Clique em Confirmar para começar a usá-lo. O link vale 24 horas e funciona uma vez só.',
      ],
      button: {
        label: 'Confirmar',
        url: `${url(CONFIRM_EMAIL_PATH)}#token=${token}`,
      },
      footnote: 'Se não foi você que pediu, ignore este e-mail: nada muda.',
    },
  };
}

/** Para a conta que já usa o e-mail que outra pessoa pediu. */
export function emailInUseEmail(to: string): EmailToSend {
  return {
    to,
    template: 'email-in-use',
    content: {
      subject: 'Tentaram usar o seu e-mail na DaskClinic',
      headline: 'Tentaram usar o seu e-mail em outra conta',
      paragraphs: [
        'Alguém pediu para usar este e-mail como acesso de outra conta da DaskClinic. Como ele já é o da sua, nada mudou, e a pessoa não ficou sabendo.',
        'Se foi você, escolha outro e-mail para a outra conta. Se não foi, não é preciso fazer nada.',
      ],
    },
  };
}

/** Vai para o e-mail antigo, com o link que desfaz a troca. */
export function emailChangedEmail(
  to: string,
  client: ClientInfo,
  token: string,
): EmailToSend {
  return {
    to,
    template: 'email-changed',
    content: {
      subject: 'O e-mail da sua conta da DaskClinic foi trocado',
      headline: 'O seu e-mail de acesso foi trocado',
      paragraphs: [
        'A sua conta passou a usar outro e-mail para entrar, e este não serve mais. Se foi você, não é preciso fazer nada.',
        'Se não foi, clique em "Não fui eu": voltamos para este e-mail, encerramos todas as sessões, bloqueamos a senha atual e você cria uma nova. O link vale 24 horas e funciona uma vez só.',
      ],
      button: {
        label: 'Não fui eu',
        url: `${url(NOT_ME_PATH)}#token=${token}`,
      },
      facts: facts(client),
    },
  };
}

/** Para o e-mail de hoje, quando a clínica pede a troca. */
export function emailChangeRequestedEmail(
  to: string,
  { name, clinic }: { name: string; clinic: { name: string } },
  token: string,
): EmailToSend {
  return {
    to,
    template: 'email-change-requested',
    content: {
      subject: 'Pediram para trocar o seu e-mail da DaskClinic',
      headline: 'Pediram para trocar o seu e-mail de acesso',
      paragraphs: [
        `${name}, ${ofClinic(clinic.name)}, pediu para trocar o seu e-mail de acesso. Nada muda até você confirmar o código enviado ao e-mail novo.`,
      ],
      button: {
        label: 'Não fui eu',
        url: `${url(NOT_ME_PATH)}#token=${token}`,
      },
    },
  };
}

/** O mesmo aviso, quando foi o suporte. */
export function emailChangeRequestedBySupportEmail(
  to: string,
  token: string,
): EmailToSend {
  return {
    to,
    template: 'email-change-requested',
    content: {
      subject: 'Pediram para trocar o seu e-mail da DaskClinic',
      headline: 'Pediram para trocar o seu e-mail de acesso',
      paragraphs: [
        'A equipe da DaskClinic pediu para trocar o seu e-mail de acesso. Nada muda até o e-mail novo ser confirmado.',
      ],
      button: {
        label: 'Não fui eu',
        url: `${url(NOT_ME_PATH)}#token=${token}`,
      },
    },
  };
}

/** Nome ou celular mudados por alguém da clínica. */
export function editedByTeamEmail(
  to: string,
  { name, clinic }: { name: string; clinic: { name: string } },
  /** "o seu nome", "o seu celular". */
  what: string,
): EmailToSend {
  return {
    to,
    template: 'account-edited',
    content: {
      subject: 'Os dados da sua conta da DaskClinic mudaram',
      headline: 'Os dados da sua conta mudaram',
      paragraphs: [
        `${name}, ${ofClinic(clinic.name)}, mudou ${what}. Se não reconhece a mudança, fale com a clínica.`,
      ],
      button: { label: 'Abrir o Meu perfil', url: url(PROFILE_PATH) },
    },
  };
}

/** O aviso com o "não fui eu": o link também vai depois do `#`. */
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
