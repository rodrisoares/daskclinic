import type { IconName } from '@/components/icon';
import { ofClinic, theClinic } from '@/lib/session/person';
import type { ClinicSituation } from '@/lib/session/session-api';
import { planDates } from './plan-dates';
import type { SubscriptionView } from './subscription-api';

/** O quadro do teste só aparece nos últimos dias. */
const TRIAL_NOTICE_DAYS = 3;

export interface PlanStep {
  title: string;
  detail: string;
}

/** O quadro da assinatura no Início dos donos. */
export interface PlanNotice {
  tone: 'info' | 'danger' | 'neutral';
  icon: IconName;
  title: string;
  chip: string;
  text: string;
  steps: PlanStep[];
  /** Em que etapa a clínica está, e a etiqueta dela. */
  current: number;
  currentLabel: string;
  /** Até quando dá para dispensar, e o texto que fica no lugar. */
  dismiss: { until: string; short: string } | null;
  /** Por que não dá para dispensar. */
  pinned: string | null;
}

interface NoticeContext {
  clinicName: string;
  timeZone: string;
  now: number;
}

const UNTIL_PAID = 'Este aviso fica fixo até o pagamento ser confirmado.';
const BACK_ON_PAYMENT =
  'Assim que o pagamento for confirmado, tudo volta na hora.';

const days = (count: number) =>
  count === 1 ? 'falta 1 dia' : `faltam ${count} dias`;

/** "O teste grátis acabou em 11/12." */
export function lockReason(
  { readOnlyBecause, trialEndsAt, graceEndsAt }: SubscriptionView,
  timeZone: string,
): string {
  const end = readOnlyBecause === 'TRIAL' ? trialEndsAt : graceEndsAt;
  if (!end) return '';
  const what = readOnlyBecause === 'TRIAL' ? 'O teste grátis' : 'O prazo extra';
  return `${what} acabou em ${planDates(timeZone, 0).dayMonth(end)}.`;
}

/** O que o quadro diz agora, ou `null` se não há o que avisar. */
export function planNotice(
  view: SubscriptionView,
  { clinicName, timeZone, now }: NoticeContext,
): PlanNotice | null {
  const date = planDates(timeZone, now);
  const { situation, trialEndsAt, pastDueSince, graceEndsAt } = view;
  const overdueSteps = (since: string, end: string): PlanStep[] => [
    { title: 'Vencimento', detail: date.short(since) },
    {
      title: 'Prazo extra de 7 dias',
      detail: `${date.dayMonth(since, 1)} a ${date.dayMonth(end)}`,
    },
    {
      title: 'Somente leitura',
      detail: `a partir de ${date.dayMonth(end, 1)}`,
    },
  ];
  const trialSteps = (end: string): PlanStep[] => [
    { title: 'Teste grátis', detail: `até ${date.short(end)}` },
    {
      title: 'Somente leitura',
      detail: `a partir de ${date.short(end, 1)}, sem pagamento`,
    },
  ];

  if (situation === 'TRIAL' && trialEndsAt) {
    const left = date.daysUntil(trialEndsAt);
    if (left > TRIAL_NOTICE_DAYS || left < 0) return null;
    return {
      tone: 'info',
      icon: 'hourglass',
      title:
        left === 0
          ? 'Seu teste grátis acaba hoje'
          : left === 1
            ? 'Seu teste grátis acaba amanhã'
            : `Faltam ${left} dias do seu teste grátis`,
      chip: `Até ${date.short(trialEndsAt)}`,
      text: `O teste ${ofClinic(clinicName)} vai até ${date.long(trialEndsAt)}, às 23:59. Até lá, dá para mudar as vagas em Meu plano, sem custo. Sem pagamento, a partir de ${date.dayMonth(trialEndsAt, 1)} a clínica fica em somente leitura: você e a equipe veem tudo, mas não dá para criar nem alterar. Os dados continuam guardados.`,
      steps: trialSteps(trialEndsAt),
      current: 0,
      currentLabel: left === 0 ? 'Hoje: último dia' : `Hoje: ${days(left)}`,
      dismiss: {
        until: date.dayMonth(trialEndsAt),
        short: `Teste grátis até ${date.short(trialEndsAt)}.`,
      },
      pinned: null,
    };
  }

  if (situation === 'PAST_DUE' && pastDueSince && graceEndsAt) {
    // O dia de hoje conta: no último, ainda dá para pagar.
    const left = date.daysUntil(graceEndsAt) + 1;
    return {
      tone: 'danger',
      icon: 'alert',
      title: `Pagamento atrasado desde ${date.dayMonth(pastDueSince)}`,
      chip: `Prazo extra até ${date.short(graceEndsAt)}`,
      text: `Pague até ${date.long(graceEndsAt)}, para a clínica não entrar em somente leitura. Até lá, tudo funciona normalmente.`,
      steps: overdueSteps(pastDueSince, graceEndsAt),
      current: 1,
      currentLabel: left <= 1 ? 'Hoje: último dia' : `Hoje: ${days(left)}`,
      dismiss: null,
      pinned: UNTIL_PAID,
    };
  }

  if (situation === 'READ_ONLY' && view.readOnlySince) {
    const steps =
      view.readOnlyBecause === 'PAST_DUE' && pastDueSince && graceEndsAt
        ? overdueSteps(pastDueSince, graceEndsAt)
        : trialEndsAt
          ? trialSteps(trialEndsAt)
          : [];
    return {
      tone: 'danger',
      icon: 'lock',
      title: 'A clínica está em somente leitura',
      chip: `Desde ${date.short(view.readOnlySince)}`,
      text: `${lockReason(view, timeZone)} Você e a equipe veem tudo, mas ninguém cria nem altera nada. ${BACK_ON_PAYMENT}`,
      steps,
      current: steps.length - 1,
      currentLabel: 'Hoje',
      dismiss: null,
      pinned: UNTIL_PAID,
    };
  }

  if (situation === 'CANCELED' && view.canceledAt && view.purgeAt) {
    const purge = date.full(view.purgeAt);
    const left = Math.max(0, date.daysUntil(view.purgeAt));
    return {
      tone: 'neutral',
      icon: 'download',
      title: 'A assinatura foi cancelada',
      chip: `Em ${date.full(view.canceledAt)}`,
      text: `Até ${purge}, você vê e exporta tudo, e pode reativar a assinatura: a clínica volta como estava, com todos os dados. Nesse período, ninguém cria nem altera nada, e o link público fica fora do ar. Depois disso, os dados são apagados de vez.`,
      steps: [
        { title: 'Cancelada', detail: date.full(view.canceledAt) },
        { title: 'Exportar ou reativar', detail: `até ${purge}` },
        { title: 'Dados apagados', detail: `depois de ${purge}` },
      ],
      current: 1,
      currentLabel: left === 0 ? 'Agora: último dia' : `Agora: ${days(left)}`,
      dismiss: null,
      pinned: 'Este aviso fica fixo até a reativação ou o fim do prazo.',
    };
  }
  return null;
}

/** A faixa do alto das telas, enquanto ninguém cria nem altera. */
export function readOnlyBannerText(
  situation: ClinicSituation,
  clinicName: string,
  isOwner: boolean,
): string {
  const isCanceled = situation === 'CANCELED';
  if (isOwner) {
    return `${isCanceled ? 'A assinatura foi cancelada' : 'A clínica está em somente leitura'}. Dá para ver tudo, mas não criar nem alterar.`;
  }
  const what = isCanceled
    ? `A assinatura ${ofClinic(clinicName)} foi cancelada. Dá para ver, mas não criar nem alterar.`
    : `${theClinic(clinicName)} está em somente leitura por enquanto. Dá para ver a agenda e as fichas, mas não criar nem alterar.`;
  return `${what} Para saber mais, fale com quem é dono da clínica.`;
}
