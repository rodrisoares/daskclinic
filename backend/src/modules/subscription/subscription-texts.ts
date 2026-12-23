import type { SubscriptionNoticeKind } from '@prisma/client';
import { ofClinic, theClinic } from '../../common/utils/clinic-text';
import { dayMonth, weekdayDate } from '../../common/utils/zoned-time';
import { authConfig } from '../../config/auth-config';
import type { EmailToSend } from '../email/email.service';
import { PLAN_LINK } from '../notifications/notification-types';

export interface NoticeText {
  title: string;
  subject: string;
  body: string;
}

interface NoticeClinic {
  name: string;
  timezone: string;
}

/** `end`: o último instante do teste ou da tolerância. */
export function noticeText(
  kind: SubscriptionNoticeKind,
  { name, timezone }: NoticeClinic,
  end: Date,
  because: 'TRIAL' | 'PAST_DUE',
): NoticeText {
  if (kind === 'READ_ONLY') {
    const what = because === 'TRIAL' ? 'O teste grátis' : 'O prazo extra';
    return {
      title: 'A clínica está em somente leitura',
      subject: `${theClinic(name)} está em somente leitura`,
      body: `${what} acabou em ${dayMonth(end, timezone)}. Você e a equipe veem tudo, mas ninguém cria nem altera nada. Assim que o pagamento for confirmado, tudo volta na hora.`,
    };
  }
  const title =
    kind === 'TRIAL_3_DAYS'
      ? 'Faltam 3 dias do seu teste grátis'
      : 'Seu teste grátis acaba amanhã';
  const nextDay = new Date(end.getTime() + 1);
  return {
    title,
    subject: title,
    body: `O teste ${ofClinic(name)} vai até ${weekdayDate(end, timezone)}, às 23:59. Até lá, dá para mudar as vagas em Meu plano, sem custo. Sem pagamento, a partir de ${dayMonth(nextDay, timezone)} a clínica fica em somente leitura: você e a equipe veem tudo, mas não dá para criar nem alterar. Os dados continuam guardados.`,
  };
}

export const noticeEmail = (
  to: string,
  { title, subject, body }: NoticeText,
): EmailToSend => ({
  to,
  template: 'subscription-notice',
  content: {
    subject,
    headline: title,
    paragraphs: [body],
    button: {
      label: 'Ver Meu plano',
      url: `${authConfig().appUrl}${PLAN_LINK}`,
    },
  },
});
