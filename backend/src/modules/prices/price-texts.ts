import type { BillingCycle } from '@prisma/client';
import { ofClinic } from '../../common/utils/clinic-text';
import { reais, seatsText } from '../../common/utils/money';
import { fullDate } from '../../common/utils/zoned-time';
import type { NoticeText } from '../subscription/subscription-texts';
import { monthlyCents, type SeatPrices } from '../team/seats';

export interface PricedClinic {
  name: string;
  timezone: string;
  cycle: BillingCycle;
  seats: number;
}

/** O plano da clínica muda de valor em tal dia. */
export function priceChangeText(
  { name, timezone, cycle, seats }: PricedClinic,
  from: SeatPrices,
  to: SeatPrices,
  appliesAt: Date,
): NoticeText {
  const title = `O preço vai mudar em ${fullDate(appliesAt, timezone)}`;
  const [before, after] = [from, to].map((table) =>
    reais(monthlyCents(table, cycle, seats)),
  );
  return {
    title,
    subject: title,
    body: `O plano ${ofClinic(name)}, com ${seatsText(seats)}, passa de ${before} para ${after} por mês. Até lá, nada muda.`,
  };
}

/** A mudança avisada foi cancelada. */
export function priceKeptText(
  { name, cycle, seats }: PricedClinic,
  prices: SeatPrices,
): NoticeText {
  const title = 'O preço não vai mais mudar';
  return {
    title,
    subject: title,
    body: `O plano ${ofClinic(name)} continua em ${reais(monthlyCents(prices, cycle, seats))} por mês.`,
  };
}
