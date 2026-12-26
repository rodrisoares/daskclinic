import { samePeriods } from '@/lib/clinic-settings/clinic-hours';
import type {
  Period,
  WeekDay,
} from '@/lib/clinic-settings/clinic-settings-api';
import {
  formatCents,
  formatMoney,
  onlyDigits,
  parseMoney,
} from '@/lib/format/format';
import { email as emailField } from '@/lib/forms/schemas';
import { seatsText } from '@/lib/plan/plan-prices';
import type { ClinicType } from '@/lib/platform/clinics-api';
import { isSameName } from '@/lib/services/service-texts';
import type { ClinicRole } from '@/lib/session/session-api';
import type {
  OnboardingAttending,
  OnboardingPersonInput,
  OnboardingSeats,
  OnboardingServiceInput,
  OnboardingView,
} from './onboarding-api';

export const LAST_STEP = 7;

export const STEP_NAMES = [
  'Tipo de clínica',
  'Dados da clínica',
  'Horário de funcionamento',
  'Você também atende?',
  'Serviços',
  'Equipe',
  'Link público',
];

/** O passo do endereço, sem passar do primeiro que falta. */
export function stepOf(param: string | null, reached: number): number {
  const step = Number(param);
  return Number.isInteger(step) && step >= 1
    ? Math.min(step, reached)
    : reached;
}

/* Horários */

/** Os dias que mudaram. */
export const changedDays = (
  saved: WeekDay[],
  draft: Record<number, Period[]>,
): WeekDay[] =>
  saved
    .filter(
      ({ weekday, periods }) =>
        draft[weekday] && !samePeriods(draft[weekday], periods),
    )
    .map(({ weekday }) => ({ weekday, periods: draft[weekday] }));

export const draftedWeek = (
  saved: WeekDay[],
  draft: Record<number, Period[]>,
): WeekDay[] =>
  saved.map(({ weekday, periods }) => ({
    weekday,
    periods: draft[weekday] ?? periods,
  }));

/** "08:00 às 18:00", ou os dois períodos do dia. */
export const dayText = (periods: Period[], between = ' às '): string =>
  periods.length === 0
    ? 'Fechado'
    : periods
        .map(({ opensAt, closesAt }) => `${opensAt}${between}${closesAt}`)
        .join(' e ');

const SHORT = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** Os dias seguidos com o mesmo horário, juntos: "Seg a sex". */
export function weekGroups(week: WeekDay[], between?: string) {
  const groups: { days: WeekDay[]; hours: string }[] = [];
  for (const day of week) {
    const hours = dayText(day.periods, between);
    const last = groups.at(-1);
    if (last?.hours === hours) last.days.push(day);
    else groups.push({ days: [day], hours });
  }
  return groups.map(({ days, hours }) => {
    const first = SHORT[days[0].weekday - 1];
    const last = SHORT[days[days.length - 1].weekday - 1];
    const label =
      days.length === 1
        ? first
        : `${first} ${days.length === 2 ? 'e' : 'a'} ${last}`;
    return { label: capital(label), hours };
  });
}

/* Quem atende */

/** No primeiro acesso, o "Sim" já vem marcado. */
export const savedAttending = ({
  step,
  attending,
}: OnboardingView): OnboardingAttending =>
  step <= 4 ? { ...attending, alsoAttends: true } : attending;

/* Serviços */

export interface ServiceRow {
  key: string;
  id?: string;
  suggestion?: string;
  name: string;
  /** Só os números. */
  duration: string;
  /** Como foi digitado: "1.200,00". */
  price: string;
  isOffered: boolean;
  /** Aparece no link quando está marcado. */
  showOnline: boolean;
}

export type RowErrors<Field extends string> = Record<
  string,
  Partial<Record<Field, string>>
>;

/**
 * Os serviços que já existem e as sugestões do tipo que ainda não viraram um. As
 * sugestões só vêm marcadas na primeira vez.
 */
export function savedServices(
  { services, suggestions, step }: OnboardingView,
  type: ClinicType | null,
): ServiceRow[] {
  const isFresh = step <= 5 && services.length === 0;
  const missing = (type ? suggestions[type] : []).filter(
    ({ name }) => !services.some((service) => isSameName(service.name, name)),
  );
  return [
    ...services.map((service) => ({
      ...{ key: service.id, id: service.id, name: service.name },
      duration: String(service.durationMinutes),
      price: formatCents(service.priceCents),
      isOffered: service.isActive,
      showOnline: service.showOnline,
    })),
    ...missing.map((service) => ({
      ...{ key: service.key, suggestion: service.key, name: service.name },
      duration: String(service.durationMinutes),
      price: formatCents(service.priceCents),
      isOffered: isFresh && service.isOffered,
      showOnline: service.showOnline,
    })),
  ];
}

/** Trocou o tipo: as sugestões mudam, e o que é da pessoa fica. */
export const withNewType = (
  next: ServiceRow[],
  draft: ServiceRow[],
): ServiceRow[] => [
  ...next.map(
    (row) => (row.id && draft.find(({ id }) => id === row.id)) || row,
  ),
  ...draft.filter(({ id, suggestion }) => !id && !suggestion),
];

export const cleanDuration = (text: string): string =>
  onlyDigits(text).slice(0, 3);

const MAX_PRICE_CENTS = 9_999_999;

export function serviceErrors(
  rows: ServiceRow[],
): RowErrors<'name' | 'duration' | 'price'> {
  const errors: RowErrors<'name' | 'duration' | 'price'> = {};
  // Só o que vai para a API: a sugestão desmarcada não é criada.
  for (const row of rows.filter(({ id, isOffered }) => id || isOffered)) {
    const minutes = Number(row.duration);
    const cents = parseMoney(row.price);
    const problems = {
      ...(!row.name.trim() && { name: 'Escreva o nome do serviço.' }),
      ...(row.duration === ''
        ? { duration: 'Informe a duração.' }
        : (minutes < 5 || minutes > 720) && {
            duration: 'Use de 5 a 720 minutos.',
          }),
      ...(cents === null
        ? { price: 'Informe o preço.' }
        : cents > MAX_PRICE_CENTS && { price: 'Valor muito alto.' }),
    };
    if (Object.keys(problems).length > 0) errors[row.key] = problems;
  }
  return errors;
}

export const toServiceInput = ({
  id,
  suggestion,
  name,
  duration,
  price,
  isOffered,
}: ServiceRow): OnboardingServiceInput => ({
  ...(id ? { id } : suggestion && { suggestion }),
  name: name.trim(),
  durationMinutes: Number(duration),
  priceCents: parseMoney(price) ?? 0,
  isOffered,
});

export const offeredText = (rows: ServiceRow[]): string => {
  const count = rows.filter(({ isOffered }) => isOffered).length;
  return `${count} de ${rows.length} ${rows.length === 1 ? 'serviço' : 'serviços'} ${count === 1 ? 'marcado' : 'marcados'}`;
};

/* Equipe */

export interface PersonRow {
  key: string;
  name: string;
  email: string;
  role: ClinicRole;
}

export const newPerson = (): PersonRow => ({
  key: crypto.randomUUID(),
  ...{ name: '', email: '', role: 'PROFESSIONAL' },
});

export const isBlankPerson = ({ name, email }: PersonRow): boolean =>
  !name.trim() && !email.trim();

const emailOf = (text: string): string | null => {
  const result = emailField().safeParse(text);
  return result.success ? result.data : null;
};

/** O convite pronto para enviar, ou `null` se falta algo. */
export function toPersonInput(row: PersonRow): OnboardingPersonInput | null {
  const name = row.name.trim();
  const email = emailOf(row.email);
  return name && email ? { name, email, role: row.role } : null;
}

export function peopleErrors(rows: PersonRow[]): RowErrors<'name' | 'email'> {
  const errors: RowErrors<'name' | 'email'> = {};
  for (const row of rows) {
    if (isBlankPerson(row)) continue;
    const problems = {
      ...(!row.name.trim() && { name: 'Digite o nome.' }),
      ...(!row.email.trim()
        ? { email: 'Digite o e-mail.' }
        : !emailOf(row.email) && { email: 'Digite um e-mail válido.' }),
    };
    if (Object.keys(problems).length > 0) errors[row.key] = problems;
  }
  return errors;
}

/** Leva os erros "services.2.name" da API à linha de cada um. */
export function rowErrorsOf(
  fields: Record<string, string>,
  rows: { key: string }[],
  names: Record<string, string>,
): RowErrors<string> {
  const errors: RowErrors<string> = {};
  for (const [path, message] of Object.entries(fields)) {
    const [, index, field] = path.split('.');
    const row = rows[Number(index)];
    if (!row || !field) continue;
    errors[row.key] = { ...errors[row.key], [names[field] ?? field]: message };
  }
  return errors;
}

/* Vagas */

/** O plano com outra quantidade de vagas, por mês. */
const planCents = (
  { total, monthlyCents, seatMonthlyCents }: OnboardingSeats,
  seats: number,
): number | null =>
  monthlyCents === null || seatMonthlyCents === null
    ? null
    : monthlyCents + seatMonthlyCents * (seats - total);

/** O que custa ter outra quantidade de vagas. */
export function costText(seats: OnboardingSeats, total: number): string {
  const cents = planCents(seats, total);
  if (cents === null) return '';
  const price = `${formatMoney(cents)} por mês`;
  return seats.isTrial
    ? `Sem custo no teste. A 1ª fatura sai com as vagas do fim do teste: ${price}.`
    : `O plano passa para ${price}. Uma vaga criada no meio do ciclo é cobrada pelo mês inteiro.`;
}

export const freeText = (free: number): string =>
  free <= 0 ? 'nenhuma livre' : free === 1 ? '1 livre' : `${free} livres`;

/** O aviso do passo "Você também atende?". */
export function attendingSeatsText(
  { total, initial, chosenAtSignup, others }: OnboardingSeats,
  attends: boolean,
) {
  const free = total - others.length - (attends ? 1 : 0);
  const left =
    free <= 0
      ? 'não fica nenhuma livre'
      : free === 1
        ? 'fica 1 livre'
        : `ficam ${free} livres`;
  return {
    title:
      chosenAtSignup && total === initial
        ? `Você escolheu ${seatsText(total)} no cadastro.`
        : `A clínica tem ${seatsText(total)}.`,
    text: `${attends ? 'Se atender, você ocupa 1 e' : 'Sem atender, você não ocupa vaga e'} ${left} para os profissionais. A recepção não ocupa vaga.`,
  };
}

/** As vagas com os convites da lista, contadas como a API conta. */
export function seatsWith(
  { seats, attending }: Pick<OnboardingView, 'seats' | 'attending'>,
  rows: PersonRow[],
) {
  const used = seats.others.length + (attending.alsoAttends ? 1 : 0);
  const asking = rows.filter(
    (row) => row.role === 'PROFESSIONAL' && toPersonInput(row),
  );
  const needed = used + asking.length;
  /** Quem não cabe nas vagas de agora. */
  const lacking = new Set(
    asking.slice(Math.max(0, seats.total - used)).map(({ key }) => key),
  );
  return {
    ...{ used, asking, needed, lacking },
    isShort: needed > seats.total && asking.length > 0,
  };
}
