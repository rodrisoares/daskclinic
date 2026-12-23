import { useId } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { SOON_MESSAGE } from '@/components/soon-link';
import { Button } from '@/components/ui/button';
import { StatusTag } from '@/components/ui/status-tag';
import { CYCLE_NAMES } from '@/lib/plan/plan-prices';
import type { BillingCycle } from '@/lib/plan/plan-prices';
import { cn } from '@/lib/utils';

const SoonTag = () => <StatusTag>Em breve</StatusTag>;

/** Um cartão de Meu plano. */
export function PlanCard({
  icon,
  title,
  soon,
  className,
  children,
}: {
  icon?: IconName;
  title: string;
  /** A parte ainda não existe. */
  soon?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'flex min-w-0 flex-col gap-3.5 rounded-[14px] border border-surface-border bg-surface px-4 py-4 md:px-5 md:py-[18px]',
        className,
      )}
    >
      <div className="flex items-center gap-3">
        {icon && (
          <span className="flex size-8 flex-none items-center justify-center rounded-lg bg-brand-soft text-brand-soft-text">
            <Icon name={icon} strokeWidth={2} />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2
            id={id}
            className="font-heading text-[17px] leading-[1.3] font-semibold"
          >
            {title}
          </h2>
          {soon && <SoonTag />}
        </div>
      </div>
      {children}
    </section>
  );
}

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

const Soon = () => (
  <p className="text-sm leading-[1.45] text-label">{SOON_MESSAGE}</p>
);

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
    <PlanCard title="Fatura" soon className="border-t-[5px] border-t-brand">
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-3">
          <Soon />
          <div className="flex flex-wrap gap-2.5">
            <Off>Já paguei</Off>
            <Off icon="download">Baixar a fatura (PDF)</Off>
          </div>
        </div>
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-2 rounded-xl border border-surface-border bg-surface-raised px-3.5 py-3 md:max-w-[360px]">
          <h3 className="text-sm font-semibold">Como pagar</h3>
          <Soon />
        </div>
      </div>
    </PlanCard>
  );
}

export function PhotoSpaceSoon() {
  return (
    <PlanBlock
      label="Espaço para fotos"
      soon
      action={<Off icon="plus">Mais espaço</Off>}
    >
      <Soon />
    </PlanBlock>
  );
}

export function CouponSoon() {
  return (
    <PlanBlock label="Cupom ou desconto" soon action={<Off>Aplicar cupom</Off>}>
      <Soon />
    </PlanBlock>
  );
}

const CYCLES: BillingCycle[] = ['MONTHLY', 'SEMIANNUAL', 'ANNUAL'];

export function CycleSoon({ cycle }: { cycle: BillingCycle }) {
  return (
    <PlanCard icon="clock" title="Ciclo de cobrança" soon>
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
    </PlanCard>
  );
}

/** Os cartões do fim, que chegam com a cobrança. */
export function BillingSoon() {
  return (
    <>
      <PlanCard icon="chart" title="Próxima fatura" soon>
        <Soon />
      </PlanCard>
      <PlanCard icon="gift" title="Indique uma clínica" soon>
        <Soon />
      </PlanCard>
      <PlanCard icon="document" title="Dados de cobrança" soon>
        <Soon />
      </PlanCard>
      <PlanCard title="Histórico de faturas" soon>
        <Soon />
      </PlanCard>
      <PlanCard
        title="Cancelar a assinatura"
        soon
        className="border-error-soft-border"
      >
        <Soon />
        <Off>Pedir o cancelamento</Off>
      </PlanCard>
    </>
  );
}
