import { localDate } from '../../common/utils/zoned-time';
import { ADULT_AGE } from './patient-options';

/** As datas do cadastro andam como texto, `aaaa-mm-dd`, que ordena sozinho. */
export const dayOf = (date: Date | null): string | null =>
  date && date.toISOString().slice(0, 10);

export const dateOf = (day: string | null): Date | null =>
  day === null ? null : new Date(`${day}T00:00:00.000Z`);

export const todayIn = (timeZone: string): string =>
  localDate(new Date(), timeZone);

/** Os anos completos. Quem nasceu em 29/02 faz anos em 01/03 nos anos comuns. */
export const ageOn = (birthDate: string, today: string): number =>
  Number(today.slice(0, 4)) -
  Number(birthDate.slice(0, 4)) -
  (today.slice(5) < birthDate.slice(5) ? 1 : 0);

/** A idade, ou `null` sem a data de nascimento. */
export const ageOf = (birthDate: string | null, today: string) =>
  birthDate === null ? null : ageOn(birthDate, today);

/** Sem a data de nascimento, não se sabe: não conta como menor. */
export const isMinorOn = (birthDate: string | null, today: string): boolean =>
  birthDate !== null && ageOn(birthDate, today) < ADULT_AGE;

/** Quem nasceu até este dia já tem 18 anos. O dia pode não existir (29/02). */
export function adultBornUntil(today: string): string {
  const year = Number(today.slice(0, 4)) - ADULT_AGE;
  const day = `${year}${today.slice(4)}`;
  const isLeap = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
  return today.endsWith('-02-29') && !isLeap ? `${year}-02-28` : day;
}

export const monthOf = (day: string): number => Number(day.slice(5, 7));
