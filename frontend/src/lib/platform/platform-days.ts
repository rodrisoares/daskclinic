import { formatDate } from '@/lib/format/format';
import {
  addDays,
  clockTime,
  dayOf,
  PLATFORM_TIME_ZONE,
} from '@/lib/notifications/notification-times';

/** O dia de um instante no horário de Brasília: "aaaa-mm-dd". */
export const platformDay = (at: string | number): string =>
  dayOf(clockTime(at, PLATFORM_TIME_ZONE));

/** "09/12/2026", no horário de Brasília. */
export const platformDate = (at: string): string => formatDate(platformDay(at));

/** "09/12", ou com o ano quando ele não é o de agora. */
export function shortPlatformDate(at: string, now: number): string {
  const day = platformDay(at);
  const text = formatDate(day);
  return day.slice(0, 4) === platformDay(now).slice(0, 4)
    ? text.slice(0, 5)
    : text;
}

/** O dia de um instante no fuso da clínica: "aaaa-mm-dd". */
export const clinicDay = (at: string | number, timezone: string): string =>
  dayOf(clockTime(at, timezone));

/** "hoje", "amanhã" ou "em 11/12". */
export function dayInText(day: string, today: string): string {
  if (day === today) return 'hoje';
  if (day === addDays(today, 1)) return 'amanhã';
  return `em ${formatDate(day).slice(0, 5)}`;
}
