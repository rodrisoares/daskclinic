import { endOfDay } from '../../../common/utils/zoned-time';

export const TRIAL_DAYS = 7;

/**
 * O último instante do teste: o fim do 7º dia depois de hoje, no relógio da
 * clínica. Quem começa em 08/12 usa até o fim de 15/12.
 */
export const trialEnd = (start: Date, timeZone: string): Date =>
  endOfDay(start, timeZone, TRIAL_DAYS);
