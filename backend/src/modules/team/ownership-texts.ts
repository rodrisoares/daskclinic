import { inClinic, ofClinic, theClinic } from '../../common/utils/clinic-text';
import { authConfig } from '../../config/auth-config';
import type { EmailToSend } from '../email/email.service';
import { OWNERSHIP_LINK } from '../notifications/notification-types';

interface OwnershipText {
  title: string;
  subject: string;
  body: string;
  button: string;
}

/** O que cada lado recebe. O e-mail repete o aviso do sino. */
export const ownershipTexts = {
  requested: (holder: string, clinic: string): OwnershipText => ({
    title: 'Pedido de titularidade',
    subject: `Pedido de titularidade ${ofClinic(clinic)}`,
    body: `${holder} quer passar a titularidade ${ofClinic(clinic)} para você. Ao aceitar, você passa a cuidar do plano e dos donos.`,
    button: 'Ver o pedido',
  }),
  accepted: (person: string, clinic: string): OwnershipText => ({
    title: 'Titularidade aceita',
    subject: `Titularidade aceita ${inClinic(clinic)}`,
    body: `${person} aceitou. Agora é titular ${ofClinic(clinic)}, e você continua como dono(a).`,
    button: 'Ver a titularidade',
  }),
  declined: (person: string, clinic: string): OwnershipText => ({
    title: 'Titularidade recusada',
    subject: `Titularidade recusada ${inClinic(clinic)}`,
    body: `${person} recusou a titularidade ${ofClinic(clinic)}. Você continua titular.`,
    button: 'Ver a titularidade',
  }),
};

export const ownershipCanceledText = (holder: string, clinic: string) => ({
  title: 'Pedido de titularidade cancelado',
  body: `${holder} cancelou o pedido de titularidade ${ofClinic(clinic)}.`,
});

export const ownershipEmail = (
  to: string,
  { title, subject, body, button }: OwnershipText,
): EmailToSend => ({
  to,
  template: 'team-ownership',
  content: {
    subject,
    headline: title,
    paragraphs: [body],
    button: { label: button, url: `${authConfig().appUrl}${OWNERSHIP_LINK}` },
  },
});

export const twoFactorRequiredText = (clinic: string) =>
  `${theClinic(clinic)} passou a exigir a verificação em duas etapas. Configure em Meu perfil ou na próxima vez que entrar.`;
