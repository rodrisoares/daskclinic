import type { ClinicRole } from '@prisma/client';
import { authConfig } from '../../config/auth-config';
import type { EmailToSend } from '../email/email.service';
import { TEAM_LINK } from '../notifications/notification-types';

/** Sem supor o gênero de ninguém. */
export const ROLE_NAME: Record<ClinicRole, string> = {
  OWNER: 'dono(a)',
  RECEPTION: 'recepção',
  PROFESSIONAL: 'profissional',
};
/** "Agora você é da recepção". */
const ROLE_NOW: Record<ClinicRole, string> = {
  ...ROLE_NAME,
  RECEPTION: 'da recepção',
};
/** "convidou você para entrar como parte da recepção". */
const ROLE_AS: Record<ClinicRole, string> = {
  ...ROLE_NAME,
  RECEPTION: 'parte da recepção',
};

const url = (path: string) => `${authConfig().appUrl}${path}`;

const longDate = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  }).format(date);

/** O link vai depois do `#`, que o navegador não manda a servidor nenhum. */
export function inviteEmail({
  to,
  inviter,
  clinic,
  role,
  expiresAt,
  token,
}: {
  to: string;
  inviter: string;
  clinic: { name: string; timezone: string };
  role: ClinicRole;
  expiresAt: Date;
  token: string;
}): EmailToSend {
  return {
    to,
    template: 'team-invite',
    content: {
      subject: `${inviter} convidou você para a ${clinic.name}`,
      headline: `Convite para a ${clinic.name}`,
      paragraphs: [
        `${inviter} convidou você para entrar na ${clinic.name} como ${ROLE_AS[role]}, na DaskClinic. O convite vale até ${longDate(expiresAt, clinic.timezone)}.`,
        'Se você já tem conta com este e-mail, é só entrar com a sua senha.',
      ],
      button: {
        label: 'Ver o convite',
        url: `${url('/convite')}#token=${token}`,
      },
      footnote:
        'Se você não conhece esta clínica, ignore este e-mail ou recuse o convite pela página.',
    },
  };
}

export const inviteTexts = {
  accepted: (name: string) => ({
    title: 'Convite aceito',
    body: `${name} aceitou o convite e já faz parte da equipe.`,
  }),
  declined: (name: string, role: ClinicRole) => ({
    title: 'Convite recusado',
    body: `${name} recusou o convite de ${ROLE_NAME[role]}.`,
  }),
  requested: (name: string) => ({
    title: 'Pedido de convite novo',
    body: `O convite de ${name} venceu, e a pessoa pediu outro.`,
  }),
};

/** O e-mail repete o aviso do sino. */
export function inviteNewsEmail(
  to: string,
  { title, body }: { title: string; body: string },
  clinicName: string,
): EmailToSend {
  return {
    to,
    template: 'team-invite-news',
    content: {
      subject: `${title} na ${clinicName}`,
      headline: title,
      paragraphs: [body],
      button: { label: 'Abrir Usuários', url: url(TEAM_LINK) },
    },
  };
}

export const roleChangedText = (role: ClinicRole, clinicName: string) => ({
  title: 'Seu papel mudou',
  body: `Agora você é ${ROLE_NOW[role]} na ${clinicName}.`,
});

export function reactivatedEmail(to: string, clinicName: string): EmailToSend {
  return {
    to,
    template: 'team-reactivated',
    content: {
      subject: `O seu acesso à ${clinicName} voltou`,
      headline: 'O seu acesso voltou',
      paragraphs: [
        `O seu acesso à ${clinicName} voltou. Entre com o mesmo e-mail e a mesma senha.`,
      ],
      button: { label: 'Entrar', url: url('/entrar') },
    },
  };
}
