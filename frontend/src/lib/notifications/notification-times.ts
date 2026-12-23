/*
 * As datas dos avisos, no fuso da clínica. Aqui, um "horário" é o do relógio
 * dela, em texto: "2026-12-22T14:05". Assim ele se compara como texto.
 */

/** O fuso da equipe da plataforma. */
export const PLATFORM_TIME_ZONE = 'America/Sao_Paulo';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
export const SNOOZE_MIN_MS = 5 * MINUTE;
export const SNOOZE_MAX_MS = 90 * DAY;

/** O horário de um instante no relógio da clínica. */
export function clockTime(at: Date | string | number, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(new Date(at))
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export const dayOf = (clock: string) => clock.slice(0, 10);
const timeOf = (clock: string) => clock.slice(11);

/** Outro dia do calendário. */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00Z`) + days * DAY)
    .toISOString()
    .slice(0, 10);
}

const WEEKDAYS = [
  'domingo',
  'segunda',
  'terça',
  'quarta',
  'quinta',
  'sexta',
  'sábado',
];

/** "07/12", ou "07/12/2025" quando não é deste ano. */
function shortDate(day: string, today: string): string {
  const [year, month, date] = day.split('-');
  return `${date}/${month}${year === today.slice(0, 4) ? '' : `/${year}`}`;
}

/** "quarta, 09/12" */
export const weekdayDate = (day: string, today: string) =>
  `${WEEKDAYS[new Date(`${day}T00:00Z`).getUTCDay()]}, ${shortDate(day, today)}`;

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** "hoje, 07:02", "ontem, 19:10" ou "04/12, 16:50". */
export function momentText(at: string, now: number, timeZone: string): string {
  const clock = clockTime(at, timeZone);
  const today = dayOf(clockTime(now, timeZone));
  const day = dayOf(clock);
  if (day === today) return `hoje, ${timeOf(clock)}`;
  if (day === addDays(today, -1)) return `ontem, ${timeOf(clock)}`;
  return `${shortDate(day, today)}, ${timeOf(clock)}`;
}

/** Quando um aviso chegou: "há 2 min", "hoje, 07:02" ou "04/12, 16:50". */
export function sinceText(at: string, now: number, timeZone: string): string {
  const minutes = Math.floor((now - Date.parse(at)) / MINUTE);
  if (minutes < 60) return `há ${Math.max(1, minutes)} min`;
  return momentText(at, now, timeZone);
}

/** O título de um dia da lista: "Hoje", "Ontem" ou "Sexta, 04/12". */
export function dayTitle(day: string, now: number, timeZone: string): string {
  const today = dayOf(clockTime(now, timeZone));
  if (day === today) return 'Hoje';
  if (day === addDays(today, -1)) return 'Ontem';
  return capitalize(weekdayDate(day, today));
}

/** Quando um adiado volta: "hoje, às 10:20", "amanhã, às 09:00"... */
export function returnText(clock: string, today: string): string {
  const day = dayOf(clock);
  const time = `às ${timeOf(clock)}`;
  if (day === today) return `hoje, ${time}`;
  if (day === addDays(today, 1)) return `amanhã, ${time}`;
  return `${weekdayDate(day, today)}, ${time}`;
}

export interface SnoozeOption {
  label: string;
  detail: string;
  until: string;
}

/** As duas opções prontas do "Adiar até". */
export function snoozeOptions(now: number, timeZone: string): SnoozeOption[] {
  const today = dayOf(clockTime(now, timeZone));
  const inOneHour = clockTime(now + 60 * MINUTE, timeZone);
  const tomorrow = `${addDays(today, 1)}T09:00`;
  return [
    {
      label: 'Daqui a 1 hora',
      detail: capitalize(returnText(inOneHour, today)),
      until: inOneHour,
    },
    {
      label: 'Amanhã às 9h',
      detail: `${capitalize(weekdayDate(dayOf(tomorrow), today))}, às 09:00`,
      until: tomorrow,
    },
  ];
}

/** O primeiro e o último dia que o adiamento aceita. */
export const snoozeDays = (now: number, timeZone: string) => ({
  min: dayOf(clockTime(now + SNOOZE_MIN_MS, timeZone)),
  max: dayOf(clockTime(now + SNOOZE_MAX_MS, timeZone)),
});

/** O que há de errado na data e na hora escolhidas, ou `null`. */
export function snoozeProblem(
  { date, time }: { date: string; time: string },
  now: number,
  timeZone: string,
): string | null {
  if (!date || !time) return 'Escolha a data e a hora.';
  const chosen = `${date}T${time}`;
  if (chosen < clockTime(now + SNOOZE_MIN_MS, timeZone)) {
    return 'Escolha um horário a pelo menos 5 minutos de agora.';
  }
  const last = clockTime(now + SNOOZE_MAX_MS, timeZone);
  if (chosen > last) {
    const [year, month, day] = dayOf(last).split('-');
    return `O adiamento vai até 90 dias: escolha até ${day}/${month}/${year}, ${timeOf(last)}.`;
  }
  return null;
}

/** "Horário de Brasília", "Horário do Amazonas"... */
export function timeZoneName(timeZone: string): string {
  const name = new Intl.DateTimeFormat('pt-BR', {
    timeZone,
    timeZoneName: 'long',
  })
    .formatToParts(new Date())
    .find(({ type }) => type === 'timeZoneName')?.value;
  return (name ?? 'Horário da clínica').replace(
    /^Horário Padrão /i,
    'Horário ',
  );
}
