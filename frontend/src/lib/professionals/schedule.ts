import { dayName, samePeriods } from '@/lib/clinic-settings/clinic-hours';
import type {
  Period,
  WeekDay,
} from '@/lib/clinic-settings/clinic-settings-api';
import type { SettingsChange } from '@/lib/clinic-settings/settings-change';
import { joinNames } from '@/lib/session/person';

const SHORT = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

/** Os dias seguidos com os mesmos períodos, juntos. */
function groupsOf(week: WeekDay[]) {
  const groups: { first: number; last: number; periods: Period[] }[] = [];
  for (const { weekday, periods } of week) {
    const last = groups[groups.length - 1];
    if (last?.last === weekday - 1 && samePeriods(last.periods, periods)) {
      last.last = weekday;
    } else groups.push({ first: weekday, last: weekday, periods });
  }
  return groups;
}

const daysText = (first: number, last: number, link: string): string =>
  first === last ? SHORT[first - 1] : SHORT[first - 1] + link + SHORT[last - 1];

const range = ({ opensAt, closesAt }: Period) => `${opensAt}–${closesAt}`;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const hasSchedule = (week: WeekDay[]): boolean =>
  week.some(({ periods }) => periods.length > 0);

/** "seg–sex 08:00–12:00, 13:00–17:00; sáb 08:00–12:00", no antes e depois. */
export const scheduleSummary = (week: WeekDay[]): string =>
  groupsOf(week)
    .filter(({ periods }) => periods.length > 0)
    .map(
      ({ first, last, periods }) =>
        `${daysText(first, last, '–')} ${periods.map(range).join(', ')}`,
    )
    .join('; ') || 'sem horários';

/** "Seg a sex, 08:00–17:00, almoço 12:00–13:00; sáb, 08:00–12:00". */
export function scheduleText(week: WeekDay[]): string {
  const parts = groupsOf(week)
    .filter(({ periods }) => periods.length > 0)
    .map(({ first, last, periods }) => {
      const days = daysText(first, last, ' a ');
      if (periods.length !== 2) {
        return `${days}, ${periods.map(range).join(' e ')}`;
      }
      const [morning, afternoon] = periods;
      const pause = {
        opensAt: morning.closesAt,
        closesAt: afternoon.opensAt,
      };
      const name =
        pause.opensAt >= '11:00' && pause.opensAt < '14:00'
          ? 'almoço'
          : 'intervalo';
      const whole = {
        opensAt: morning.opensAt,
        closesAt: afternoon.closesAt,
      };
      return `${days}, ${range(whole)}, ${name} ${range(pause)}`;
    });
  return parts.length > 0 ? capital(parts.join('; ')) : 'Sem horários ainda';
}

/** "seg a sex, das 08:00 às 19:00; sáb, das 08:00 às 13:00; dom, fechada". */
export const clinicWeekText = (week: WeekDay[]): string =>
  groupsOf(week)
    .map(
      ({ first, last, periods }) =>
        `${daysText(first, last, ' a ')}, ${
          periods.length === 0
            ? 'fechada'
            : joinNames(
                periods.map(
                  ({ opensAt, closesAt }) => `das ${opensAt} às ${closesAt}`,
                ),
              )
        }`,
    )
    .join('; ');

const fits = (period: Period, clinic: Period[]) =>
  clinic.some(
    ({ opensAt, closesAt }) =>
      opensAt <= period.opensAt && period.closesAt <= closesAt,
  );

/** O que há de errado num dia da grade, ou vazio. */
export function scheduleProblem(periods: Period[], clinic: Period[]): string {
  if (
    periods.some(
      ({ opensAt, closesAt }) => !opensAt || !closesAt || opensAt >= closesAt,
    )
  ) {
    return 'O fim precisa ser depois do início.';
  }
  if (
    periods.some(
      ({ opensAt }, index) =>
        index > 0 && opensAt < periods[index - 1].closesAt,
    )
  ) {
    return 'Os períodos se sobrepõem.';
  }
  if (periods.every((period) => fits(period, clinic))) return '';
  return clinic.length === 0
    ? 'A clínica está fechada neste dia.'
    : `Fora do horário da clínica (${clinic.map(range).join(' e ')}).`;
}

const USUAL: Period[] = [
  { opensAt: '08:00', closesAt: '12:00' },
  { opensAt: '13:00', closesAt: '17:00' },
];

/** O dia que a pessoa passa a atender: o comum, ou o da clínica se não couber. */
export const defaultDay = (clinic: Period[]): Period[] =>
  USUAL.every((period) => fits(period, clinic)) ? USUAL : clinic;

/** Junta o período com o anterior. */
export const joinPeriods = (periods: Period[], index: number): Period[] =>
  periods.flatMap((period, place) => {
    if (place === index) return [];
    return place === index - 1
      ? [{ ...period, closesAt: periods[index].closesAt }]
      : [period];
  });

/** O que sobra da grade dentro do horário novo da clínica. */
export const cutPeriods = (periods: Period[], clinic: Period[]): Period[] =>
  periods.flatMap((period) =>
    clinic.flatMap((open) => {
      const opensAt =
        period.opensAt > open.opensAt ? period.opensAt : open.opensAt;
      const closesAt =
        period.closesAt < open.closesAt ? period.closesAt : open.closesAt;
      return opensAt < closesAt ? [{ opensAt, closesAt }] : [];
    }),
  );

const dayText = (periods: Period[]) =>
  periods.length === 0 ? 'Não atende' : periods.map(range).join(' e ');

export interface ScheduleCut {
  professionalId: string;
  displayName: string;
  days: SettingsChange[];
}

/** Quem perde parte da grade com o horário novo da clínica. */
export const scheduleCuts = (
  schedules: { professionalId: string; displayName: string; week: WeekDay[] }[],
  clinicWeek: WeekDay[],
): ScheduleCut[] =>
  schedules
    .map(({ professionalId, displayName, week }) => ({
      professionalId,
      displayName,
      days: week.flatMap(({ weekday, periods }) => {
        const left = cutPeriods(periods, clinicWeek[weekday - 1].periods);
        return samePeriods(periods, left)
          ? []
          : [
              {
                label: dayName(weekday),
                from: dayText(periods),
                to: dayText(left),
              },
            ];
      }),
    }))
    .filter(({ days }) => days.length > 0);

/** Um dia da tabela do Meu perfil: o começo, o fim e os intervalos. */
export interface DayTimes {
  on: boolean;
  start: string;
  end: string;
  /** Sempre um, pelo menos, que pode estar vazio. */
  breaks: { from: string; to: string }[];
}

const NO_BREAK = { from: '', to: '' };

export function toDayTimes(periods: Period[]): DayTimes {
  if (periods.length === 0) {
    return { on: false, start: '', end: '', breaks: [NO_BREAK] };
  }
  const breaks = periods.slice(1).map(({ opensAt }, index) => ({
    from: periods[index].closesAt,
    to: opensAt,
  }));
  return {
    on: true,
    start: periods[0].opensAt,
    end: periods[periods.length - 1].closesAt,
    breaks: breaks.length > 0 ? breaks : [NO_BREAK],
  };
}

export function toPeriods({ on, start, end, breaks }: DayTimes): Period[] {
  if (!on) return [];
  const pauses = breaks.filter(({ from, to }) => from && to);
  return [...pauses, null].map((pause, index) => ({
    opensAt: index === 0 ? start : pauses[index - 1].to,
    closesAt: pause ? pause.from : end,
  }));
}

/** O que há de errado num dia da tabela, ou vazio. */
export function dayTimesProblem(day: DayTimes, clinic: Period[]): string {
  if (!day.on) return '';
  const { start, end, breaks } = day;
  if (!start || !end || start >= end) {
    return 'O fim precisa ser depois do início.';
  }
  if (breaks.some(({ from, to }) => (from === '') !== (to === ''))) {
    return 'Preencha o início e o fim do intervalo, ou deixe os dois vazios.';
  }
  if (breaks.some(({ from, to }) => from && from >= to)) {
    return 'O fim do intervalo precisa ser depois do início dele.';
  }
  if (breaks.some(({ from, to }) => from && (from <= start || to >= end))) {
    return 'O intervalo precisa ficar entre o início e o fim do dia.';
  }
  return scheduleProblem(toPeriods(day), clinic);
}

const minutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** "8 h por dia", "7 h 30 min por dia". */
export function hoursText(periods: Period[]): string {
  const total = periods.reduce(
    (sum, { opensAt, closesAt }) => sum + minutes(closesAt) - minutes(opensAt),
    0,
  );
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return `${[hours > 0 && `${hours} h`, rest > 0 && `${rest} min`].filter(Boolean).join(' ')} por dia`;
}
