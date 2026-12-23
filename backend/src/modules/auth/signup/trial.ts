import { zonedToUtc } from '../../../common/utils/zoned-time';

export const TRIAL_DAYS = 7;

/**
 * O último instante do teste: o fim do 7º dia depois de hoje, no relógio da
 * clínica. Quem começa em 08/12 usa até o fim de 15/12.
 */
export function trialEnd(start: Date, timeZone: string): Date {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone }).format(start);
  const dayAfter = new Date(`${today}T00:00:00.000Z`);
  dayAfter.setUTCDate(dayAfter.getUTCDate() + TRIAL_DAYS + 1);
  const midnight = zonedToUtc(
    `${dayAfter.toISOString().slice(0, 10)}T00:00`,
    timeZone,
  ) as Date;
  return new Date(midnight.getTime() - 1);
}
