import type { IconName } from '@/components/icon';
import { formatDate, formatMoney } from '@/lib/format/format';
import {
  clockTime,
  momentText,
  PLATFORM_TIME_ZONE,
} from '@/lib/notifications/notification-times';
import { CYCLE_NAMES } from '@/lib/plan/plan-prices';
import type { BillingCycle } from '@/lib/plan/plan-prices';
import { joinNames } from '@/lib/session/person';
import type { ClinicSituation } from '@/lib/session/session-api';
import { planDates } from '@/lib/subscription/plan-dates';
import type {
  BlockKind,
  ClinicDetail,
  ClinicsAttention,
  EndingClinic,
  ClinicSummary,
  ClinicType,
  IdentityProof,
} from './clinics-api';
import {
  dayInText,
  clinicDay,
  platformDay,
  shortPlatformDate,
} from './platform-days';

/** Os tipos de clínica, na ordem da lista de escolha. */
export const CLINIC_TYPES: Record<ClinicType, string> = {
  FACIAL_AND_BODY: 'Estética facial e corporal',
  FACIAL_HARMONIZATION: 'Harmonização facial',
  BODY: 'Estética corporal',
  MICROPIGMENTATION: 'Micropigmentação e sobrancelhas',
  LASER_HAIR_REMOVAL: 'Depilação a laser',
  DERMATOLOGY: 'Dermatologia estética',
  OTHER: 'Outro tipo',
};

export const SITUATION_NAMES: Record<ClinicSituation, string> = {
  ACTIVE: 'Ativa',
  TRIAL: 'Em teste',
  PAST_DUE: 'Atrasada',
  READ_ONLY: 'Somente leitura',
  BLOCKED: 'Bloqueada',
  CANCELED: 'Cancelada',
};

export const CYCLE_LABELS: Record<BillingCycle, string> = {
  MONTHLY: 'Mensal',
  SEMIANNUAL: 'Semestral',
  ANNUAL: 'Anual',
};

export const BLOCK_KINDS: Record<
  BlockKind,
  { label: string; detail: string; inText: string }
> = {
  FRAUD: {
    label: 'Fraude',
    detail: 'Pagamento, cadastro ou identidade falsos.',
    inText: 'fraude',
  },
  ABUSE: {
    label: 'Abuso',
    detail: 'Uso indevido, como envio em massa.',
    inText: 'abuso',
  },
  COURT_ORDER: {
    label: 'Ordem judicial',
    detail: 'Decisão da Justiça.',
    inText: 'ordem judicial',
  },
};

export const IDENTITY_PROOFS: Record<IdentityProof, string> = {
  VIDEO_CALL: 'Videochamada com documento com foto',
  PHONE_CALL: 'Ligação para o celular da conta',
  OTHER_OWNER: 'Outra pessoa dona da clínica confirmou por escrito',
  OTHER: 'Outro jeito, explicado no motivo',
};

/** As opções de um campo de escolha, a partir de um mapa de nomes. */
export const optionsOf = (names: Record<string, string>) =>
  Object.entries(names).map(([value, label]) => ({ value, label }));

export interface ClinicAlert {
  tone: 'error' | 'warning' | 'info' | 'success';
  text: string;
}

/** O ponto final só entra se o texto escrito não tiver um. */
export const withoutPeriod = (text: string): string =>
  text.trim().replace(/[.\s]+$/, '');

function inviteAlert(clinic: ClinicSummary, now: number): ClinicAlert | null {
  const invite = clinic.holderInvite;
  if (!invite) return null;
  const { status, email, expiresAt, newInviteRequestedAt } = invite;
  const asked = newInviteRequestedAt ? ' A pessoa pediu outro.' : '';
  if (status === 'DECLINED') {
    return { tone: 'warning', text: `Convite recusado por ${email}.` };
  }
  const day = shortPlatformDate(expiresAt, now);
  return status === 'EXPIRED'
    ? {
        tone: 'warning',
        text: `O convite para ${email} venceu em ${day}.${asked}`,
      }
    : {
        tone: 'info',
        text: `Convite pendente: ${email} tem até ${day} para aceitar. O teste só começa no aceite.`,
      };
}

/** O que a clínica tem de urgente ou de novo. */
export function clinicAlert(
  clinic: ClinicSummary,
  now: number,
): ClinicAlert | null {
  const dates = planDates(clinic.timezone, now);
  const { situation, blocked, trialEndsAt, graceEndsAt } = clinic;
  if (situation === 'BLOCKED' && blocked) {
    return {
      tone: 'error',
      text: `Bloqueada desde ${shortPlatformDate(blocked.at, now)}: ${withoutPeriod(blocked.reason)} (${BLOCK_KINDS[blocked.kind].inText}).`,
    };
  }
  const invite = inviteAlert(clinic, now);
  if (invite) return invite;

  if (situation === 'TRIAL' && trialEndsAt) {
    const left = dates.daysUntil(trialEndsAt);
    const day = dates.dayMonth(trialEndsAt);
    if (left <= 1) {
      return {
        tone: 'error',
        text: `O teste termina ${left < 1 ? 'hoje' : 'amanhã'}, ${day}. Sem pagamento, vai para somente leitura.`,
      };
    }
    if (left <= 3) {
      return { tone: 'warning', text: `O teste termina em ${day}.` };
    }
    if (platformDay(clinic.createdAt) === platformDay(now)) {
      return {
        tone: 'success',
        text: `Nova hoje, ${clinic.createdByPlatform ? 'criada pela equipe da DaskClinic' : 'pelo cadastro do site'}. Teste até ${day}.`,
      };
    }
    return null;
  }
  if (situation === 'PAST_DUE' && graceEndsAt) {
    const left = dates.daysUntil(graceEndsAt);
    const day = dates.dayMonth(graceEndsAt);
    if (left < 1) return { tone: 'error', text: 'A tolerância termina hoje.' };
    if (left === 1) {
      return { tone: 'error', text: `A tolerância termina amanhã, ${day}.` };
    }
    return { tone: 'warning', text: `Tolerância até ${day}.` };
  }
  if (situation === 'READ_ONLY') {
    const since = clinic.readOnlySince
      ? ` desde ${shortPlatformDate(clinic.readOnlySince, now)}`
      : '';
    return {
      tone: 'warning',
      text: `Em somente leitura${since}: ${clinic.readOnlyBecause === 'TRIAL' ? 'o teste' : 'a tolerância'} terminou sem pagamento.`,
    };
  }
  if (situation === 'CANCELED' && clinic.canceledAt) {
    const purge = clinic.purgeAt
      ? ` Os dados são eliminados em ${shortPlatformDate(clinic.purgeAt, now)}.`
      : '';
    return {
      tone: 'warning',
      text: `Cancelada em ${shortPlatformDate(clinic.canceledAt, now)}.${purge}`,
    };
  }
  return null;
}

/** Ainda não paga: o valor é o de quando assinar. */
export const isBeforePaying = ({
  situation,
  readOnlyBecause,
}: ClinicSummary): boolean =>
  situation === 'TRIAL' ||
  (situation === 'READ_ONLY' && readOnlyBecause === 'TRIAL');

/** "Mensal · R$ 148,60 por mês". Sem valor, só o ciclo. */
export const cycleText = ({ cycle, monthlyCents }: ClinicSummary): string =>
  CYCLE_LABELS[cycle] +
  (monthlyCents === null ? '' : ` · ${formatMoney(monthlyCents)} por mês`);

export const freeSeatsOf = ({ seats, usedSeats }: ClinicSummary): number =>
  Math.max(0, seats - usedSeats);

/** "1 livre", "3 livres" ou vazio. */
export function freeSeatsText(clinic: ClinicSummary): string {
  const free = freeSeatsOf(clinic);
  return free === 0 ? '' : `${free} ${free === 1 ? 'livre' : 'livres'}`;
}

/** "hoje, 07:02". Sem nenhuma, diz isso. */
export const activityText = (at: string | null, now: number): string =>
  at ? momentText(at, now, PLATFORM_TIME_ZONE) : 'ainda não houve';

/** "Ana Lima · ana@exemplo.com", ou o convite de quem vai ser titular. */
export function holderText({ holder, holderInvite }: ClinicSummary): string {
  const person = holder ?? holderInvite;
  return person ? `${person.name} · ${person.email}` : 'Sem titular';
}

export interface AttentionCard {
  id: 'trials' | 'graces' | 'fresh';
  icon: IconName;
  tone: 'error' | 'info';
  tag: string;
  title: string;
  text: string;
  action: string;
  /** Com uma clínica só, o cartão abre ela. */
  clinicId?: string;
}

/** Os nomes que cabem no cartão. */
const NAMES_SHOWN = 3;

function namesText(names: string[]): string {
  const rest = names.length - NAMES_SHOWN;
  return rest > 0
    ? joinNames([
        ...names.slice(0, NAMES_SHOWN),
        `mais ${rest} ${rest === 1 ? 'clínica' : 'clínicas'}`,
      ])
    : joinNames(names);
}

/** Os cartões de "Para agir agora". Só entra o que tem um caso de verdade. */
export function attentionCards(
  { trials, graces, fresh }: ClinicsAttention,
  now: number,
): AttentionCard[] {
  /** O prazo conta no relógio de cada clínica, e o "hoje" também. */
  const dayOfEnd = ({ endsAt, timezone }: EndingClinic) =>
    clinicDay(endsAt, timezone);
  const endText = (clinic: EndingClinic) =>
    dayInText(dayOfEnd(clinic), clinicDay(now, clinic.timezone));
  const cards: AttentionCard[] = [];
  if (trials.length > 0) {
    const [first] = trials;
    const last = trials.map(dayOfEnd).sort().at(-1) ?? '';
    const one = trials.length === 1;
    cards.push({
      id: 'trials',
      icon: 'calendar',
      tone: 'error',
      tag: `Até ${formatDate(last).slice(0, 5)}`,
      title: `${trials.length} ${one ? 'teste termina' : 'testes terminam'} em até 3 dias`,
      text: `${first.name} termina ${endText(first)}. Um contato agora ajuda a converter.`,
      action: 'Ver os testes',
    });
  }
  if (graces.length > 0) {
    const days = new Set(graces.map(endText));
    const one = graces.length === 1;
    const names = graces.map((clinic) => `${clinic.name} (${endText(clinic)})`);
    cards.push({
      id: 'graces',
      icon: 'clock',
      tone: 'error',
      tag:
        days.size > 1
          ? 'Hoje e amanhã'
          : days.has('amanhã')
            ? 'Amanhã'
            : 'Hoje',
      title: `${graces.length} ${one ? 'tolerância' : 'tolerâncias'} no fim`,
      text: `${namesText(names)} ${one ? 'vai' : 'vão'} para somente leitura sem pagamento.`,
      action: 'Ver as atrasadas',
    });
  }
  if (fresh.length > 0) {
    const [first] = fresh;
    const one = fresh.length === 1;
    const origin = first.createdByPlatform
      ? 'criada pela equipe da DaskClinic'
      : 'pelo cadastro do site';
    const trial = first.trialEndsAt
      ? `Em teste até ${formatDate(clinicDay(first.trialEndsAt, first.timezone)).slice(0, 5)}.`
      : 'O teste começa no aceite do convite.';
    cards.push({
      id: 'fresh',
      icon: 'building',
      tone: 'info',
      tag: one
        ? `Hoje, ${clockTime(first.createdAt, PLATFORM_TIME_ZONE).slice(11)}`
        : 'Hoje',
      title: one ? '1 clínica nova' : `${fresh.length} clínicas novas`,
      text: one
        ? `${first.name}, ${origin}. ${trial}`
        : `${namesText(fresh.map(({ name }) => name))}.`,
      action: one ? 'Ver a clínica' : 'Ver as mais novas',
      ...(one && { clinicId: first.id }),
    });
  }
  return cards;
}

/** No meio da frase: "bloquear a Clínica Modelo", mas "bloquear Studio Lumi". */
export const aClinic = (name: string): string =>
  /^cl[ií]nica\b/i.test(name) ? `a ${name}` : name;

/** "Quem é titular, Ana Lima,", sem supor o gênero de ninguém. */
export const holderSubject = (name: string): string =>
  `Quem é titular, ${name},`;

/** "Tabela 2 · ciclo mensal" */
export const planText = ({
  priceTableNumber,
  cycle,
}: Pick<ClinicDetail, 'priceTableNumber' | 'cycle'>): string =>
  `${priceTableNumber === null ? '' : `Tabela ${priceTableNumber} · `}ciclo ${CYCLE_NAMES[cycle]}`;

/** Os títulos das colunas da lista de clínicas. */
export const CLINIC_HEADERS: Record<string, string> = {
  name: 'Clínica e titular',
  situation: 'Situação',
  cycle: 'Ciclo e valor por mês',
  seats: 'Vagas',
  createdAt: 'Criada em',
  lastActivityAt: 'Última atividade',
};

/** O título de uma coluna. Quem não vê os valores lê só "Ciclo". */
export const clinicHeader = (column: string, withValues: boolean): string =>
  column === 'cycle' && !withValues ? 'Ciclo' : CLINIC_HEADERS[column];
