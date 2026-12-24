import type { ClinicBlockKind } from '@prisma/client';
import { ofClinic, theClinic } from '../../../common/utils/clinic-text';
import { reais, seatsText } from '../../../common/utils/money';
import { dayMonth } from '../../../common/utils/zoned-time';
import type { EmailToSend } from '../../email/email.service';
import type { NoticeText } from '../../subscription/subscription-texts';

const BLOCK_NAME: Record<ClinicBlockKind, string> = {
  FRAUD: 'Fraude',
  ABUSE: 'Abuso',
  COURT_ORDER: 'Ordem judicial',
};

/** Com um ponto só no fim, com ou sem o de quem escreveu. */
const sentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

/** Ninguém entra na clínica bloqueada: o aviso é só o e-mail de quem é titular. */
export function clinicBlockedEmail(
  to: string,
  clinicName: string,
  { kind, reason }: { kind: ClinicBlockKind; reason: string },
): EmailToSend {
  const title = `${theClinic(clinicName)} foi bloqueada`;
  return {
    to,
    template: 'clinic-blocked',
    content: {
      subject: title,
      headline: title,
      paragraphs: [
        `${title}. Motivo: ${BLOCK_NAME[kind]}. ${sentence(reason)} Enquanto o bloqueio durar, ninguém da equipe entra e o link público fica fora do ar. Nenhum dado foi apagado.`,
      ],
    },
  };
}

export function clinicUnblockedEmail(
  to: string,
  clinicName: string,
): EmailToSend {
  const title = `${theClinic(clinicName)} foi desbloqueada`;
  return {
    to,
    template: 'clinic-unblocked',
    content: {
      subject: title,
      headline: title,
      paragraphs: [
        `${title}. A equipe já pode entrar, e o link público voltou ao ar.`,
      ],
    },
  };
}

export function trialExtendedText(
  { name, timezone }: { name: string; timezone: string },
  trialEndsAt: Date,
): NoticeText {
  const title = 'Seu teste foi estendido';
  return {
    title,
    subject: title,
    body: `O teste ${ofClinic(name)} agora vai até ${dayMonth(trialEndsAt, timezone)}, às 23:59.`,
  };
}

export function seatsChangedText(
  clinicName: string,
  seats: { from: number; to: number },
  cents: { from: number; to: number },
): NoticeText {
  const title = 'O suporte mudou as vagas';
  return {
    title,
    subject: title,
    body: `${theClinic(clinicName)} passou de ${seats.from} para ${seatsText(seats.to)}. O plano passa de ${reais(cents.from)} para ${reais(cents.to)} por mês.`,
  };
}
