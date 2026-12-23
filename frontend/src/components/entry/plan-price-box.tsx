import type { ReactNode } from 'react';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { formatMoney } from '@/lib/format/format';
import { cyclePrices, seatsText } from '@/lib/plan/plan-prices';
import type { CyclePrice, PriceTable } from '@/lib/plan/plan-prices';
import { cn } from '@/lib/utils';

const CYCLES: Record<
  CyclePrice['cycle'],
  { name: string; paid: (total: string) => string }
> = {
  MONTHLY: { name: 'Mensal', paid: () => 'pago todo mês' },
  SEMIANNUAL: { name: 'Semestral', paid: (total) => `${total} por semestre` },
  ANNUAL: { name: 'Anual', paid: (total) => `${total} por ano` },
};

/**
 * Enquanto a tabela não chega, estes valores ocupam o lugar, sem aparecer: o
 * quadro não muda de altura, e o que está embaixo não foge do toque.
 */
const PLACEHOLDER: PriceTable = {
  baseMonthlyCents: 8888,
  seatMonthlyCents: 8888,
  semiannualDiscountPct: 10,
  annualDiscountPct: 25,
};

/** O preço de cada ciclo com as vagas escolhidas. */
export function PlanPriceBox({
  prices,
  seats,
}: {
  /** Vazio enquanto a tabela não chega. */
  prices: PriceTable | undefined;
  seats: number;
}) {
  const { baseMonthlyCents, seatMonthlyCents } = prices ?? PLACEHOLDER;
  return (
    <section
      aria-labelledby="plan-price-title"
      className="flex flex-col gap-2.5 rounded-lg border border-surface-border bg-surface-raised px-3.5 py-3"
    >
      <div className="flex flex-col gap-0.5">
        <h2
          id="plan-price-title"
          className="text-[13px] font-semibold text-label"
        >
          Preço com {seatsText(seats)}
        </h2>
        <Placed loading={!prices}>
          <p className="text-xs leading-[1.45] text-subtle">
            {formatMoney(baseMonthlyCents)} por mês já com 1 vaga, mais{' '}
            {formatMoney(seatMonthlyCents)} por mês por vaga a mais.
          </p>
        </Placed>
      </div>
      {!prices && <LoadingLabel label="Carregando os preços..." />}
      <Placed loading={!prices}>
        <dl
          aria-live="polite"
          className="flex flex-col divide-y divide-surface-border overflow-hidden rounded-lg border border-surface-border bg-surface"
        >
          {cyclePrices(prices ?? PLACEHOLDER, seats).map(
            ({ cycle, discountPct, totalCents, monthlyCents }) => (
              <div
                key={cycle}
                className="flex items-start justify-between gap-3 px-3 py-[9px]"
              >
                <dt className="flex flex-col gap-0.5 text-sm font-semibold">
                  {CYCLES[cycle].name}
                  <span
                    className={cn(
                      'text-xs font-medium',
                      discountPct ? 'text-success-text' : 'text-subtle',
                    )}
                  >
                    {discountPct
                      ? `${discountPct}% a menos no valor base`
                      : 'Sem desconto'}
                  </span>
                </dt>
                <dd className="flex flex-col items-end gap-0.5 text-right">
                  <span className="text-[15px] font-semibold whitespace-nowrap">
                    {formatMoney(monthlyCents)}
                    <span className="text-xs font-normal text-subtle">
                      {' '}
                      por mês
                    </span>
                  </span>
                  <span className="text-xs text-subtle">
                    {CYCLES[cycle].paid(formatMoney(totalCents))}
                  </span>
                </dd>
              </div>
            ),
          )}
        </dl>
      </Placed>
      <p className="text-xs leading-normal text-subtle">
        O ciclo você escolhe depois, em Meu plano, até a 1ª fatura (o padrão é o
        mensal). No teste de 7 dias, sem cartão, dá para mudar as vagas à
        vontade, sem custo.
      </p>
    </section>
  );
}

/** O conteúdo pronto ou, no carregando, o cinza com o tamanho dele. */
function Placed({
  loading,
  children,
}: {
  loading: boolean;
  children: ReactNode;
}) {
  if (!loading) return children;
  return (
    <div aria-hidden className="relative">
      <div className="invisible">{children}</div>
      <Skeleton className="absolute inset-0 size-full rounded-lg" />
    </div>
  );
}
