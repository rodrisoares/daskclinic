/** A tabela de preços, em centavos por mês. */
export interface PriceTable {
  /** Já com 1 vaga. */
  baseMonthlyCents: number;
  /** Cada vaga a mais. */
  seatMonthlyCents: number;
  /** Os descontos dos ciclos, só no valor base. */
  semiannualDiscountPct: number;
  annualDiscountPct: number;
}

/** Proteção contra erro de digitação, e não uma regra das vagas. */
export const MAX_SEATS = 999;

export interface CyclePrice {
  cycle: 'MONTHLY' | 'SEMIANNUAL' | 'ANNUAL';
  months: number;
  discountPct: number;
  /** O valor base do ciclo, já com o desconto, e as vagas a mais. */
  baseCents: number;
  extraSeatsCents: number;
  /** O que se paga de uma vez, e quanto dá por mês. */
  totalCents: number;
  monthlyCents: number;
}

/** O preço de cada ciclo com essas vagas. O desconto não vale para as vagas. */
export function cyclePrices(table: PriceTable, seats: number): CyclePrice[] {
  const price = (
    cycle: CyclePrice['cycle'],
    months: number,
    discountPct: number,
  ): CyclePrice => {
    const base = Math.round(
      (table.baseMonthlyCents * months * (100 - discountPct)) / 100,
    );
    const extraSeatsCents = table.seatMonthlyCents * (seats - 1) * months;
    const totalCents = base + extraSeatsCents;
    return {
      cycle,
      months,
      discountPct,
      baseCents: base,
      extraSeatsCents,
      totalCents,
      monthlyCents: Math.round(totalCents / months),
    };
  };
  return [
    price('MONTHLY', 1, 0),
    price('SEMIANNUAL', 6, table.semiannualDiscountPct),
    price('ANNUAL', 12, table.annualDiscountPct),
  ];
}

export type BillingCycle = CyclePrice['cycle'];

/** O ciclo no meio de uma frase: "no ciclo mensal". */
export const CYCLE_NAMES: Record<BillingCycle, string> = {
  MONTHLY: 'mensal',
  SEMIANNUAL: 'semestral',
  ANNUAL: 'anual',
};

export const seatsText = (seats: number) =>
  `${seats} ${seats === 1 ? 'vaga' : 'vagas'}`;
