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

const pastDate = (field: string) =>
  fieldError(
    field,
    'Essa data já passou. Escolha de hoje em diante.',
    ErrorCode.PAST_DATE,
  );

/** O que um campo sozinho não mostra: a ordem das horas e das datas. */
export function assertHours(
  { week = [], addLocalHolidays = [], addRecesses = [] }: UpdateClinicHoursDto,
  today: string,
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
    const [first, second] = sortPeriods(periods);
    if (second && second.opensAt < first.closesAt) {
      throw fieldError(
        `week.${i}.periods`,
        'O segundo período começa antes de o primeiro acabar.',
      );
    }
  });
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
