import { useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { formatMoney } from '@/lib/format/format';
import { cyclePrices, seatsText } from '@/lib/plan/plan-prices';
import type { CyclePrice, PriceTable } from '@/lib/plan/plan-prices';
import { countText } from '@/lib/plan/team-seats';
import { cn } from '@/lib/utils';
import { SimulatorStep } from './simulator-step';
import { TrialLink } from './site-links';
import { CheckItem } from './site-parts';
import { useSitePrices } from './use-site-prices';

const CYCLES: Record<CyclePrice['cycle'], { name: string; per: string }> = {
  MONTHLY: { name: 'Mensal', per: 'por mês' },
  SEMIANNUAL: { name: 'Semestral', per: 'por semestre' },
  ANNUAL: { name: 'Anual', per: 'por ano' },
};

/** Guarda o lugar dos valores enquanto eles não chegam. Não aparece. */
const PLACEHOLDER: PriceTable = {
  baseMonthlyCents: 8888,
  seatMonthlyCents: 8888,
  semiannualDiscountPct: 10,
  annualDiscountPct: 25,
};

const BENEFITS = [
  { icon: 'grid', text: 'Todos os recursos para todos' },
  { icon: 'gift', text: '7 dias grátis, sem cartão' },
  { icon: 'pix', text: 'Pagamento por PIX' },
  { icon: 'check', text: 'Sem fidelidade' },
] as const;

/** Um valor. Sem os preços, só o lugar dele, cinza durante a primeira busca. */
function Value({
  state,
  className,
  children,
}: {
  state: 'ready' | 'loading' | 'failed';
  className?: string;
  children: ReactNode;
}) {
  if (state === 'ready') return <span className={className}>{children}</span>;
  return (
    <span aria-hidden="true" className={cn('relative', className)}>
      <span className="invisible">{children}</span>
      {state === 'loading' && (
        <Skeleton className="absolute inset-0 h-full rounded-sm" />
      )}
    </span>
  );
}

/** O que muda de um ciclo para o outro, em reais. */
function savingsText([monthly, ...longer]: CyclePrice[], chosen: CyclePrice) {
  const saved = ({ months, totalCents }: CyclePrice) =>
    monthly.totalCents * months - totalCents;
  if (chosen.cycle !== 'MONTHLY') {
    return saved(chosen) > 0
      ? `Você economiza ${formatMoney(saved(chosen))} ${CYCLES[chosen.cycle].per}: no mensal, ${chosen.months} meses custariam ${formatMoney(monthly.totalCents * chosen.months)}. `
      : '';
  }
  const [semiannual, annual] = longer.map(saved);
  const parts = [
    semiannual > 0 && `No semestral, ${formatMoney(semiannual)} a cada 6 meses`,
    annual > 0 && `No anual, ${formatMoney(annual)} por ano`,
  ].filter((part) => part !== false);
  return parts
    .map((part, index) =>
      index === 0
        ? `${part.replace(', ', ', você economiza ')}. `
        : `${part}. `,
    )
    .join('');
}

/** O preço das vagas nos três ciclos, com a conta aberta. */
export function PricePanel({ seats }: { seats: number }) {
  const [cycle, setCycle] = useState<CyclePrice['cycle']>('MONTHLY');
  const { prices, hasFailed } = useSitePrices();
  const state = prices ? 'ready' : hasFailed ? 'failed' : 'loading';
  const table = prices ?? PLACEHOLDER;
  const { baseMonthlyCents, seatMonthlyCents } = table;
  const all = cyclePrices(table, seats);
  const chosen = all.find((price) => price.cycle === cycle) ?? all[0];
  const { months, discountPct, totalCents, baseCents, extraSeatsCents } =
    chosen;
  const { name, per } = CYCLES[cycle];
  const isMonthly = months === 1;
  const extraSeats = seats - 1;
  const discount = discountPct ? `, com ${discountPct}% de desconto` : '';

  const rows = [
    {
      name: 'Valor base, já com 1 vaga',
      detail: isMonthly
        ? `${formatMoney(baseMonthlyCents)} por mês`
        : `${months} × ${formatMoney(baseMonthlyCents)} = ${formatMoney(baseMonthlyCents * months)}${discount}`,
      isPrice: true,
      cents: baseCents,
    },
    {
      name: extraSeats
        ? countText(extraSeats, 'vaga a mais', 'vagas a mais')
        : 'Vagas a mais',
      detail: !extraSeats
        ? 'nenhuma: a 1ª vaga já vem no base'
        : isMonthly
          ? `${extraSeats} × ${formatMoney(seatMonthlyCents)} por mês`
          : `${extraSeats} × ${formatMoney(seatMonthlyCents * months)} (${formatMoney(seatMonthlyCents)} × ${months} meses, sem desconto)`,
      isPrice: extraSeats > 0,
      cents: extraSeatsCents,
    },
  ];

  return (
    <div
      id="precos"
      className="flex scroll-mt-3 flex-col gap-[18px] rounded-b-3xl border-t border-surface-border bg-[#fbfcfe] px-[18px] pt-[22px] pb-6 md:px-8 md:pt-8 md:pb-[30px] xl:w-[535px] xl:flex-none xl:rounded-l-none xl:rounded-r-3xl xl:border-t-0 xl:border-l"
    >
      <SimulatorStep number={3}>Preço com {seatsText(seats)}</SimulatorStep>
      <div
        role="group"
        aria-label="Ciclo de cobrança"
        className="flex flex-col gap-2 md:grid md:grid-cols-3"
      >
        {all.map((price) => {
          const isChosen = price.cycle === cycle;
          const soft = isChosen ? 'text-site-on-navy' : 'text-subtle';
          return (
            <button
              key={price.cycle}
              type="button"
              aria-pressed={isChosen}
              onClick={() => setCycle(price.cycle)}
              className={cn(
                'grid min-h-14 grid-cols-[1fr_auto] items-center gap-x-2.5 gap-y-0.5 rounded-xl border px-3.5 py-2 text-left md:flex md:flex-col md:gap-[3px] md:px-1.5 md:py-3 md:text-center',
                isChosen
                  ? 'border-site-navy bg-site-navy text-white'
                  : 'border-site-line bg-surface hover:border-site-hover-line hover:bg-site-hover',
              )}
            >
              <span className="text-[16px] font-semibold">
                {CYCLES[price.cycle].name}
              </span>
              <Value
                state={state}
                className={cn(
                  'text-[14px] font-medium max-md:row-span-2 md:text-[13px] md:font-normal',
                  isChosen ? 'md:text-site-on-navy' : 'md:text-subtle',
                )}
              >
                {formatMoney(price.monthlyCents)} por mês
              </Value>
              <Value state={state} className={cn('text-[12px]', soft)}>
                {price.discountPct
                  ? `${price.discountPct}% a menos no base`
                  : 'Sem desconto'}
              </Value>
            </button>
          );
        })}
      </div>
      <div className="relative flex flex-col gap-1">
        {state === 'loading' && (
          <LoadingLabel label="Carregando os preços..." />
        )}
        <p aria-live="polite" className="sr-only">
          {state === 'ready' &&
            `Preço no ${name.toLowerCase()} com ${seatsText(seats)}: ${formatMoney(totalCents)} ${per}`}
        </p>
        <div
          aria-hidden="true"
          className="flex flex-wrap items-baseline gap-x-2.5"
        >
          <Value
            state={state}
            className="font-heading text-[44px] leading-none font-semibold tracking-[-1.6px] text-site-navy tabular-nums md:text-[56px]"
          >
            {formatMoney(totalCents)}
          </Value>
          <Value state={state} className="text-[17px] text-label">
            {per}
          </Value>
        </div>
        <Value state={state} className="self-start text-[14px] text-subtle">
          {isMonthly
            ? 'Cobrança todo mês, sem desconto.'
            : `Equivale a ${formatMoney(chosen.monthlyCents)} por mês.`}
        </Value>
        {state === 'failed' && (
          <p
            role="status"
            className="absolute inset-0 flex items-center text-[17px] leading-normal text-label"
          >
            Os preços aparecem aqui em instantes.
          </p>
        )}
      </div>
      <dl className="flex flex-col border-t border-dashed border-[#c9d1dc]">
        {rows.map((row) => (
          <div
            key={row.name}
            className="flex items-start gap-3 border-b border-dashed border-[#c9d1dc] py-[11px]"
          >
            <dt className="flex flex-1 flex-col items-start gap-0.5 text-[15px]">
              {row.name}
              <Value
                state={row.isPrice ? state : 'ready'}
                className="text-[13px] leading-[1.4] text-subtle"
              >
                {row.detail}
              </Value>
            </dt>
            <dd className="text-[15px] font-medium whitespace-nowrap tabular-nums">
              <Value state={state}>{formatMoney(row.cents)}</Value>
            </dd>
          </div>
        ))}
        <div className="flex items-baseline gap-3 pt-3">
          <dt className="flex-1 text-[16px] font-semibold">Total {per}</dt>
          <dd className="font-heading text-[17px] font-semibold tabular-nums">
            <Value state={state}>{formatMoney(totalCents)}</Value>
          </dd>
        </div>
      </dl>
      <p
        aria-hidden={!prices || undefined}
        className={cn(
          'flex items-start gap-2.5 rounded-xl border border-[#abefc6] bg-[#ecfdf3] px-3.5 py-3 text-[14px] leading-normal text-[#14532d]',
          !prices && 'invisible',
        )}
      >
        <Icon name="check" size={17} strokeWidth={2.2} className="mt-0.5" />
        <span>
          {savingsText(all, chosen)}O desconto vale só no valor base: cada vaga
          a mais custa {formatMoney(seatMonthlyCents)} por mês em qualquer
          ciclo.
        </span>
      </p>
      <TrialLink
        size="lg"
        className="w-full"
        seats={seats}
        label={`Testar 7 dias grátis com ${seatsText(seats)}`}
      />
      <ul className="grid grid-cols-2 gap-x-3.5 gap-y-2 text-[14px]">
        {BENEFITS.map(({ icon, text }) => (
          <CheckItem
            key={text}
            icon={icon}
            iconClassName="mt-0 text-site-link"
            className="items-center gap-2 leading-[normal]"
          >
            {text}
          </CheckItem>
        ))}
      </ul>
      <p className="text-[13px] leading-normal text-subtle">
        A recepção e dono(a) que não atende não contam no preço. O ciclo é
        escolhido em Meu plano, até a 1ª fatura.
      </p>
    </div>
  );
}
