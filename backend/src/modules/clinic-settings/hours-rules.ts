import { fieldError } from '../../common/errors/field-error';
import { ErrorCode } from '../../common/errors/error-codes';
import type { UpdateClinicHoursDto } from './clinic-settings.dto';

export interface Period {
  opensAt: string;
  closesAt: string;
}

/** Uma data do calendário no banco: a meia-noite dela em UTC. */
export const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
export const toDay = (date: Date) => date.toISOString().slice(0, 10);

/** O dia do calendário antes deste. */
export const dayBefore = (day: string): string => {
  const date = toDate(day);
  date.setUTCDate(date.getUTCDate() - 1);
  return toDay(date);
};

/** Do mais cedo para o mais tarde. As horas têm sempre 5 letras. */
export const sortPeriods = (periods: readonly Period[]): Period[] =>
  periods
    .map(({ opensAt, closesAt }) => ({ opensAt, closesAt }))
    .sort((a, b) => (a.opensAt < b.opensAt ? -1 : 1));

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
/** Sempre os 7 dias, de segunda (1) a domingo (7). */
export type Week = {
  weekday: (typeof WEEKDAYS)[number];
  periods: Period[];
}[];

/** As linhas do banco, uma por período, separadas por dia. */
export const weekOf = (rows: readonly (Period & { weekday: number })[]): Week =>
  WEEKDAYS.map((weekday) => ({
    weekday,
    periods: sortPeriods(rows.filter((row) => row.weekday === weekday)),
  }));

/** Os períodos de um dia, como a auditoria os mostra. */
export const shownPeriods = (periods: readonly Period[]): string[] =>
  periods.map(({ opensAt, closesAt }) => `${opensAt}-${closesAt}`);

const pastDate = (field: string) =>
  fieldError(
    field,
    'Essa data já passou. Escolha de hoje em diante.',
    ErrorCode.PAST_DATE,
  );

/** Os dias mandados: a ordem das horas, e um período depois do outro. */
export function assertWeek(
  week: readonly { weekday: number; periods: readonly Period[] }[],
): void {
  const days = new Set<number>();
  week.forEach(({ weekday, periods }, i) => {
    if (days.has(weekday)) {
      throw fieldError(`week.${i}.weekday`, 'O mesmo dia veio duas vezes.');
    }
    days.add(weekday);
    if (periods.some(({ opensAt, closesAt }) => closesAt <= opensAt)) {
      throw fieldError(
        `week.${i}.periods`,
        'O fim precisa vir depois do começo.',
      );
    }
    const inOrder = sortPeriods(periods);
    if (
      inOrder.some(
        ({ opensAt }, at) => at > 0 && opensAt < inOrder[at - 1].closesAt,
      )
    ) {
      throw fieldError(
        `week.${i}.periods`,
        'O segundo período começa antes de o primeiro acabar.',
      );
    }
  });
}

/** O que um campo sozinho não mostra: a ordem das horas e das datas. */
export function assertHours(
  { week = [], addLocalHolidays = [], addRecesses = [] }: UpdateClinicHoursDto,
  today: string,
): void {
  assertWeek(week);
  addLocalHolidays.forEach(({ date }, i) => {
    if (date < today) throw pastDate(`addLocalHolidays.${i}.date`);
  });
  addRecesses.forEach(({ startDate, endDate }, i) => {
    if (startDate < today) throw pastDate(`addRecesses.${i}.startDate`);
    if (endDate < startDate) {
      throw fieldError(
        `addRecesses.${i}.endDate`,
        'O recesso termina antes de começar.',
      );
    }
  });
}
