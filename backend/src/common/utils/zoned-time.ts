/** O fuso de quem não está numa clínica: a plataforma e a conta. */
export const DEFAULT_TIME_ZONE = 'America/Sao_Paulo';

/** Quanto o relógio do fuso está à frente do UTC neste momento, em ms. */
function offsetAt(instant: number, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
      .formatToParts(instant)
      .map(({ type, value }) => [type, Number(value)]),
  );
  const wall = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return wall - Math.floor(instant / 1000) * 1000;
}

/**
 * O momento de uma data e hora do relógio do fuso (`2026-12-22T09:00`), ou
 * `null` quando a data não existe, como 30/02.
 */
export function zonedToUtc(local: string, timeZone: string): Date | null {
  const wall = Date.parse(`${local}:00.000Z`);
  if (
    Number.isNaN(wall) ||
    new Date(wall).toISOString().slice(0, 16) !== local
  ) {
    return null;
  }
  // A segunda conta acerta os dias em que o horário de verão começa ou acaba.
  const guess = wall - offsetAt(wall, timeZone);
  return new Date(wall - offsetAt(guess, timeZone));
}

/** A data no relógio do fuso: `2026-12-22`. */
export const localDate = (instant: Date, timeZone: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone }).format(instant);

/** O último instante do dia, no fuso, tantos dias depois. */
export function endOfDay(start: Date, timeZone: string, daysLater = 0): Date {
  const dayAfter = new Date(`${localDate(start, timeZone)}T00:00:00.000Z`);
  dayAfter.setUTCDate(dayAfter.getUTCDate() + daysLater + 1);
  const midnight = zonedToUtc(
    `${dayAfter.toISOString().slice(0, 10)}T00:00`,
    timeZone,
  ) as Date;
  return new Date(midnight.getTime() - 1);
}

/** "22/12, 07:02", no fuso indicado. */
export function shortDateTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/** "11/12", no fuso indicado. */
export const dayMonth = (date: Date, timeZone: string): string =>
  new Intl.DateTimeFormat('pt-BR', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
  }).format(date);

/** "sexta, 11/12", no fuso indicado. */
export function weekdayDate(date: Date, timeZone: string): string {
  const weekday = new Intl.DateTimeFormat('pt-BR', {
    timeZone,
    weekday: 'long',
  }).format(date);
  return `${weekday.replace('-feira', '')}, ${dayMonth(date, timeZone)}`;
}

/** A hora do relógio do fuso, de 0 a 23. */
export const localHour = (instant: Date, timeZone: string): number =>
  Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      hour: 'numeric',
    }).format(instant),
  );

/** "30/12/2026", no fuso indicado. */
export const fullDate = (date: Date, timeZone: string): string =>
  new Intl.DateTimeFormat('pt-BR', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);

/** O começo de um dia (`2026-12-22`) no fuso, ou `null` se ele não existe. */
export const startOfDay = (day: string, timeZone: string): Date | null =>
  zonedToUtc(`${day}T00:00`, timeZone);
