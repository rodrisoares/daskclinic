import { z } from 'zod';
import { api } from '@/lib/api/client';
import type { PriceTable } from './plan-prices';

const amount = z.number().nonnegative();
const priceTable: z.ZodType<PriceTable> = z.object({
  baseMonthlyCents: amount,
  seatMonthlyCents: amount,
  semiannualDiscountPct: amount,
  annualDiscountPct: amount,
});

export const pricesApi = {
  /**
   * Os preços para uma clínica nova. Não precisa de login. Uma resposta sem os
   * valores conta como falha, para o site não mostrar um preço quebrado.
   */
  current: async () => priceTable.parse(await api.get<unknown>('/prices')),
};
