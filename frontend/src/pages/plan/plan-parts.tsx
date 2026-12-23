import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { SectionCard, SoonTag, SoonText } from '@/components/ui/section-card';
import { Button } from '@/components/ui/button';
import { CYCLE_NAMES } from '@/lib/plan/plan-prices';
import type { BillingCycle } from '@/lib/plan/plan-prices';
import { cn } from '@/lib/utils';

/** Um bloco cinza dentro do cartão, como o das vagas. */
export function PlanBlock({
  label,
  soon,
  action,
  children,
}: {
  label: string;
  soon?: boolean;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-surface-border bg-surface-raised px-3.5 py-3 dark:[--button-secondary:var(--surface-raised-2)]">
      <div className="flex min-w-0 flex-1 basis-60 flex-col items-start gap-1.5">
        <span className="flex flex-wrap items-center gap-2 text-[13px] text-subtle">
          {label}
          {soon && <SoonTag />}
        </span>
        {children}
      </div>
      {action}
    </div>
  );
}

const Off = ({ icon, children }: { icon?: IconName; children: ReactNode }) => (
  <Button
    variant="secondary"
    disabled
    className="self-start max-md:h-12 max-md:w-full"
  >
    {icon && <Icon name={icon} strokeWidth={2} />}
    {children}
  </Button>
);

export function InvoiceSoon() {
  return (
    <SectionCard title="Fatura" soon className="border-t-[5px] border-t-brand">
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-3">
          <SoonText />
          <div className="flex flex-wrap gap-2.5">
            <Off>Já paguei</Off>
            <Off icon="download">Baixar a fatura (PDF)</Off>
          </div>
        </div>
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-2 rounded-xl border border-surface-border bg-surface-raised px-3.5 py-3 md:max-w-[360px]">
          <h3 className="text-sm font-semibold">Como pagar</h3>
          <SoonText />
        </div>
      </div>
    </SectionCard>
  );
}

export function PhotoSpaceSoon() {
  return (
    <PlanBlock
      label="Espaço para fotos"
      soon
      action={<Off icon="plus">Mais espaço</Off>}
    >
      <SoonText />
    </PlanBlock>
  );
}

export function CouponSoon() {
  return (
    <PlanBlock label="Cupom ou desconto" soon action={<Off>Aplicar cupom</Off>}>
      <SoonText />
    </PlanBlock>
  );
}

const CYCLES: BillingCycle[] = ['MONTHLY', 'SEMIANNUAL', 'ANNUAL'];

export function CycleSoon({ cycle }: { cycle: BillingCycle }) {
  return (
    <SectionCard icon="clock" title="Ciclo de cobrança" soon>
      <div
        role="group"
        aria-label="Ciclo de cobrança"
        className="grid grid-cols-1 gap-2.5 min-[480px]:grid-cols-3"
      >
        {CYCLES.map((option) => {
          const on = option === cycle;
          const name = CYCLE_NAMES[option];
          return (
            <button
              key={option}
              type="button"
              disabled
              aria-pressed={on}
              className={cn(
                'flex flex-col items-start gap-0.5 rounded-xl border p-3 text-left text-sm font-semibold disabled:cursor-not-allowed',
                on
                  ? 'border-brand bg-info-soft inset-ring inset-ring-brand'
                  : 'border-surface-border text-subtle',
              )}
            >
              {name.charAt(0).toUpperCase() + name.slice(1)}
              <span className="text-xs font-normal text-label">
                {on ? 'O ciclo de hoje' : 'Em breve'}
              </span>
            </button>
          );
        })}
      </div>
    </SectionCard>
  );
}

/** Os cartões do fim, que chegam com a cobrança. */
export function BillingSoon() {
  return (
    <>
      <SectionCard icon="chart" title="Próxima fatura" soon>
        <SoonText />
      </SectionCard>
      <SectionCard icon="gift" title="Indique uma clínica" soon>
        <SoonText />
      </SectionCard>
      <SectionCard icon="document" title="Dados de cobrança" soon>
        <SoonText />
      </SectionCard>
      <SectionCard title="Histórico de faturas" soon>
        <SoonText />
      </SectionCard>
      <SectionCard
        title="Cancelar a assinatura"
        soon
        className="border-error-soft-border"
      >
        <SoonText />
        <Off>Pedir o cancelamento</Off>
      </SectionCard>
    </>
  );
}
