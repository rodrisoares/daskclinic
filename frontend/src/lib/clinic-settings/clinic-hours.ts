import { formatDate } from '@/lib/format/format';
import type {
  ClinicHours,
  ClinicHoursChanges,
  HolidayScope,
  Period,
} from './clinic-settings-api';
import type { SettingsChange } from './settings-change';

const DAYS = [
  { name: 'Segunda', inText: 'segunda', short: 'seg' },
  { name: 'Terça', inText: 'terça', short: 'ter' },
  { name: 'Quarta', inText: 'quarta', short: 'qua' },
  { name: 'Quinta', inText: 'quinta', short: 'qui' },
  { name: 'Sexta', inText: 'sexta', short: 'sex' },
  { name: 'Sábado', inText: 'sábado', short: 'sáb' },
  { name: 'Domingo', inText: 'domingo', short: 'dom' },
];

/** 1 é segunda, 7 é domingo. */
export const dayName = (weekday: number): string => DAYS[weekday - 1].name;

/** "na segunda", mas "no sábado" e "no domingo". */
export const onDay = (weekday: number): string =>
  `${weekday > 5 ? 'no' : 'na'} ${DAYS[weekday - 1].inText}`;

/** "seg", de uma data do calendário. */
export const weekdayOf = (date: string): string =>
  DAYS[(new Date(`${date}T00:00Z`).getUTCDay() + 6) % 7].short;

/** Um dia que passa a abrir. */
export const DEFAULT_PERIOD: Period = { opensAt: '08:00', closesAt: '18:00' };
const BREAK_START = '12:00';
const BREAK_END = '13:00';

export const canAddBreak = (periods: Period[]): boolean =>
  periods.length === 1 &&
  periods[0].opensAt < BREAK_START &&
  periods[0].closesAt > BREAK_END;

/** Parte o dia em dois, com o intervalo do almoço. */
export const withBreak = ([period]: Period[]): Period[] => [
  { opensAt: period.opensAt, closesAt: BREAK_START },
  { opensAt: BREAK_END, closesAt: period.closesAt },
];

/** Junta os dois períodos num só. */
export const withoutBreak = ([first, second]: Period[]): Period[] => [
  { opensAt: first.opensAt, closesAt: second.closesAt },
];

/** O que há de errado nos horários de um dia, ou vazio. */
export function periodsProblem(periods: Period[]): string {
  if (
    periods.some(
      ({ opensAt, closesAt }) => !opensAt || !closesAt || opensAt >= closesAt,
    )
  ) {
    return 'O fim precisa ser depois do início.';
  }
  return periods.length === 2 && periods[0].closesAt > periods[1].opensAt
    ? 'Os dois períodos se sobrepõem.'
    : '';
}

export interface NewHoliday {
  id: string;
  date: string;
  name: string;
  scope: HolidayScope;
}

export interface NewRecess {
  id: string;
  startDate: string;
  endDate: string;
  name: string;
}

/**
 * Só o que a pessoa mudou, e não uma cópia da tela: assim, o que outra aba salvar
 * aparece no que ela não mexeu.
 */
export interface HoursDraft {
  /** Por dia da semana. */
  week: Record<number, Period[]>;
  /** Fecha ou abre, por feriado nacional. */
  nationalHolidays: Record<string, boolean>;
  localHolidays: NewHoliday[];
  recesses: NewRecess[];
  removedIds: string[];
}

export const EMPTY_HOURS_DRAFT: HoursDraft = {
  week: {},
  nationalHolidays: {},
  localHolidays: [],
  recesses: [],
  removedIds: [],
};

const byDate = (a: { date: string }, b: { date: string }) =>
  a.date.localeCompare(b.date);
const byStart = (a: { startDate: string }, b: { startDate: string }) =>
  a.startDate.localeCompare(b.startDate);

/** O salvo com as mudanças por cima, como a tela mostra. */
export function draftedHours(saved: ClinicHours, draft: HoursDraft) {
  const isKept = ({ id }: { id: string }) => !draft.removedIds.includes(id);
  return {
    week: saved.week.map(({ weekday, periods }) => ({
      weekday,
      periods: draft.week[weekday] ?? periods,
    })),
    nationalHolidays: saved.nationalHolidays.map((holiday) => ({
      ...holiday,
      isClosed: draft.nationalHolidays[holiday.id] ?? holiday.isClosed,
    })),
    localHolidays: [
      ...saved.localHolidays.filter(isKept),
      ...draft.localHolidays,
    ].sort(byDate),
    recesses: [...saved.recesses.filter(isKept), ...draft.recesses].sort(
      byStart,
    ),
  };
}

export const samePeriods = (one: Period[], other: Period[]): boolean =>
  one.length === other.length &&
  one.every(
    ({ opensAt, closesAt }, index) =>
      opensAt === other[index].opensAt && closesAt === other[index].closesAt,
  );

const periodsText = (periods: Period[]): string =>
  periods.length === 0
    ? 'Fechada'
    : periods
        .map(({ opensAt, closesAt }) => `${opensAt}–${closesAt}`)
        .join(' e ');

const dayBefore = (day: string): string => {
  const date = new Date(`${day}T00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
};

/** "28/12/2026 a 30/12/2026", ou só o dia, se for um. */
export const recessText = ({
  startDate,
  endDate,
}: Pick<NewRecess, 'startDate' | 'endDate'>): string =>
  startDate === endDate
    ? formatDate(startDate)
    : `${formatDate(startDate)} a ${formatDate(endDate)}`;

const opensText = (isClosed: boolean) => (isClosed ? 'Fecha' : 'Abre');
const NOTHING = '—';

/** O que mudou, para a API e para o "o que muda". */
export function hoursChanges(saved: ClinicHours, draft: HoursDraft) {
  const { week: days, nationalHolidays: holidays } = draftedHours(saved, draft);
  const week = days.filter(
    ({ periods }, index) => !samePeriods(periods, saved.week[index].periods),
  );
  const nationalHolidays = holidays.filter(
    ({ isClosed }, index) =>
      isClosed !== saved.nationalHolidays[index].isClosed,
  );
  const removed = ({ id }: { id: string }) => draft.removedIds.includes(id);
  const removedHolidays = saved.localHolidays.filter(removed);
  const removedRecesses = saved.recesses.filter(removed);

  const rows: SettingsChange[] = [
    ...week.map(({ weekday, periods }) => ({
      label: dayName(weekday),
      from: periodsText(saved.week[weekday - 1].periods),
      to: periodsText(periods),
    })),
    ...nationalHolidays.map(({ name, date, isClosed }) => ({
      label: `${name} (${formatDate(date)})`,
      from: opensText(!isClosed),
      to: opensText(isClosed),
    })),
    ...draft.localHolidays.map(({ name, date }) => ({
      label: `Feriado: ${name}`,
      from: NOTHING,
      to: `Fecha em ${formatDate(date)}`,
    })),
    ...removedHolidays.map(({ name, date }) => ({
      label: `Feriado: ${name}`,
      from: `Fecha em ${formatDate(date)}`,
      to: 'Removido',
    })),
    ...draft.recesses.map((recess) => ({
      label: `Recesso: ${recess.name}`,
      from: NOTHING,
      to: recessText(recess),
    })),
    ...removedRecesses.map((recess) => ({
      label: `Recesso: ${recess.name}`,
      from: recessText(recess),
      // O que já começou termina ontem: os dias que passaram ficam.
      to:
        recess.startDate < saved.today
          ? recessText({ ...recess, endDate: dayBefore(saved.today) })
          : 'Removido',
    })),
  ];

  const removeClosureIds = [...removedHolidays, ...removedRecesses].map(
    ({ id }) => id,
  );
  const changes: ClinicHoursChanges = {
    ...(week.length > 0 && { week }),
    ...(nationalHolidays.length > 0 && {
      nationalHolidays: nationalHolidays.map(({ id, isClosed }) => ({
        id,
        isClosed,
      })),
    }),
    ...(draft.localHolidays.length > 0 && {
      addLocalHolidays: draft.localHolidays.map(({ date, name, scope }) => ({
        date,
        name,
        scope,
      })),
    }),
    ...(draft.recesses.length > 0 && {
      addRecesses: draft.recesses.map(({ startDate, endDate, name }) => ({
        startDate,
        endDate,
        name,
      })),
    }),
    ...(removeClosureIds.length > 0 && { removeClosureIds }),
  };

  const wrong = days.find(({ periods }) => periodsProblem(periods));
  return {
    rows,
    changes,
    changedDays: new Set(week.map(({ weekday }) => weekday)),
    /** O que impede de salvar, ou vazio. */
    blocked: wrong
      ? `Corrija o horário de ${dayName(wrong.weekday)}: ${periodsProblem(wrong.periods).toLowerCase()}`
      : '',
  };
}

const PAST = 'Escolha uma data de hoje em diante.';
/** O que foi preenchido e não entrou na lista. */
export const NOT_ADDED = 'Clique em Adicionar ou limpe os campos.';

/**
 * O que falta para cadastrar um feriado, ou vazio. Um dia só tem um feriado,
 * contando os nacionais.
 */
export function holidayProblem(
  { date, name }: Pick<NewHoliday, 'date' | 'name'>,
  today: string,
  taken: { date: string }[],
): string {
  if (!date || !name.trim()) return 'Preencha a data e o nome do feriado.';
  if (date < today) return PAST;
  return taken.some((holiday) => holiday.date === date)
    ? 'Já há um feriado nesse dia.'
    : '';
}

type Days = Pick<NewRecess, 'startDate' | 'endDate'>;

/** O que falta para marcar um recesso, ou vazio. Dois não se cruzam. */
export function recessProblem(
  { startDate, endDate }: Days,
  today: string,
  taken: Days[],
): string {
  if (!startDate || !endDate) return 'Preencha o início e o fim do recesso.';
  if (endDate < startDate) {
    return 'O fim precisa ser no mesmo dia ou depois do início.';
  }
  if (startDate < today) return PAST;
  return taken.some(
    (recess) => recess.startDate <= endDate && recess.endDate >= startDate,
  )
    ? 'Já há um recesso nesses dias.'
    : '';
}
