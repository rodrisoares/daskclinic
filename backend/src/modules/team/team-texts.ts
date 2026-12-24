import type { ClinicRole } from '@prisma/client';
import {
  forClinic,
  inClinic,
  namedClinic,
  ofClinic,
  toClinic,
} from '../../common/utils/clinic-text';
import { fullDate } from '../../common/utils/zoned-time';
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

/** O link vai depois do `#`, que o navegador não manda a servidor nenhum. */
export const inviteUrl = (token: string) => `${url('/convite')}#token=${token}`;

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
      subject: `${inviter} convidou você para ${forClinic(clinic.name)}`,
      headline: `Convite para ${forClinic(clinic.name)}`,
      paragraphs: [
        `${inviter} convidou você para entrar ${inClinic(clinic.name)} como ${ROLE_AS[role]}, na DaskClinic. O convite vale até ${fullDate(expiresAt, clinic.timezone)}.`,
        'Se você já tem conta com este e-mail, é só entrar com a sua senha.',
      ],
      button: {
        label: 'Ver o convite',
        url: inviteUrl(token),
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

/** Os avisos à plataforma sobre o convite de quem vai ser titular. */
export const holderInviteTexts = {
  declined: (name: string, clinicName: string) => ({
    title: 'Convite recusado',
    body: `${name} recusou o convite ${ofClinic(clinicName)}.`,
  }),
  requested: (name: string, clinicName: string) => ({
    title: 'Pedido de convite novo',
    body: `O convite de ${name} para ${forClinic(clinicName)} venceu, e a pessoa pediu outro.`,
  }),
};

/** O convite de quem vai ser titular de uma clínica criada pela plataforma. */
export function holderInviteEmail({
  to,
  name,
  clinic,
  hasAccount,
  expiresAt,
  token,
}: {
  to: string;
  name: string;
  clinic: { name: string; timezone: string };
  hasAccount: boolean;
  expiresAt: Date;
  token: string;
}): EmailToSend {
  const start = hasAccount ? 'Entre com a sua conta' : 'Crie a sua conta';
  return {
    to,
    template: 'holder-invite',
    content: {
      subject: `Sua clínica na DaskClinic: ${clinic.name}`,
      headline: `Olá, ${name.split(' ')[0]}`,
      paragraphs: [
        `A equipe da DaskClinic criou ${namedClinic(clinic.name)} para você. ${start} para começar o teste grátis de 7 dias, com todos os recursos.`,
      ],
      button: {
        label: hasAccount ? 'Entrar com a minha conta' : 'Criar minha conta',
        url: inviteUrl(token),
      },
      footnote: `O convite vale até ${fullDate(expiresAt, clinic.timezone)}. Se não foi você que pediu, ignore este e-mail.`,
    },
  };
}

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
      subject: `${title} ${inClinic(clinicName)}`,
      headline: title,
      paragraphs: [body],
      button: { label: 'Abrir Usuários', url: url(TEAM_LINK) },
    },
  };
}

export const roleChangedText = (role: ClinicRole, clinicName: string) => ({
  title: 'Seu papel mudou',
  body: `Agora você é ${ROLE_NOW[role]} ${inClinic(clinicName)}.`,
});

export function reactivatedEmail(to: string, clinicName: string): EmailToSend {
  return {
    to,
    template: 'team-reactivated',
    content: {
      subject: `O seu acesso ${toClinic(clinicName)} voltou`,
      headline: 'O seu acesso voltou',
      paragraphs: [
        `O seu acesso ${toClinic(clinicName)} voltou. Entre com o mesmo e-mail e a mesma senha.`,
      ],
      button: { label: 'Entrar', url: url('/entrar') },
    },
  };
}
