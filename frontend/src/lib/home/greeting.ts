import { clockTime } from '@/lib/notifications/notification-times';

/** "Bom dia" a partir das 5h, "Boa tarde" das 12h e "Boa noite" das 18h. */
export function greetingAt(now: number, timeZone: string): string {
  const hour = Number(clockTime(now, timeZone).slice(11, 13));
  if (hour < 5 || hour >= 18) return 'Boa noite';
  return hour < 12 ? 'Bom dia' : 'Boa tarde';
}

/** "Terça, 8 de dezembro de 2026" */
export function todayText(
  now: number,
  timeZone: string,
  withYear = true,
): string {
  const text = new Intl.DateTimeFormat('pt-BR', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: withYear ? 'numeric' : undefined,
  })
    .format(now)
    .replace('-feira', '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "dezembro" */
export const monthName = (now: number, timeZone: string): string =>
  new Intl.DateTimeFormat('pt-BR', { timeZone, month: 'long' }).format(now);
