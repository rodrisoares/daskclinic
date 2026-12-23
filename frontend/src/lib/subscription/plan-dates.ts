import { formatDate } from '@/lib/format/format';
import {
  addDays,
  clockTime,
  dayOf,
  weekdayDate,
} from '@/lib/notifications/notification-times';

const DAY_MS = 24 * 60 * 60_000;

/** As datas dos avisos da assinatura, no fuso da clínica. */
export function planDates(timeZone: string, now: number) {
  const today = dayOf(clockTime(now, timeZone));
  const day = (at: string, plus = 0) =>
    addDays(dayOf(clockTime(at, timeZone)), plus);
  return {
    /** "sexta, 11/12" */
    long: (at: string) => weekdayDate(day(at), today),
    /** "sex, 11/12" */
    short: (at: string, plus = 0) =>
      weekdayDate(day(at, plus), today).replace(/^(...)[^,]*/, '$1'),
    /** "11/12" */
    dayMonth: (at: string, plus = 0) => formatDate(day(at, plus)).slice(0, 5),
    /** "11/12/2026" */
    full: (at: string) => formatDate(day(at)),
    /** Quantos dias do calendário faltam. No próprio dia, 0. */
    daysUntil: (at: string) =>
      Math.round((Date.parse(day(at)) - Date.parse(today)) / DAY_MS),
  };
}
