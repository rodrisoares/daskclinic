import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import { formatMoney } from '@/lib/format/format';
import { cn } from '@/lib/utils';
import { TrialLink } from './site-links';
import { SiteHeading, SiteSection, StepNumber } from './site-parts';

/** O funil de exemplo, com os números fictícios da Clínica Modelo. */
const FUNNEL = [
  {
    name: 'Avaliações',
    count: 31,
    share: 'base do funil',
    bar: 'w-full bg-[#bbdefb]',
    lost: '4 avaliações ficaram sem proposta.',
    lostColor: 'text-[#ffd27a]',
  },
  {
    name: 'Orçamentos',
    count: 27,
    share: '87,1% das avaliações',
    bar: 'w-[87.1%] bg-[#64b5f6]',
    lost: '13 não fecharam: 6 recusados, 3 vencidos e 4 ainda abertos.',
    lostColor: 'text-[#ffb4ab]',
  },
  {
    name: 'Aprovados',
    count: 14,
    share: '45,2% das avaliações',
    bar: 'w-[45.2%] bg-[#81c784]',
  },
];

const MONTHS = [
  { name: 'Setembro', rate: '34,4%', bar: 'w-[76.1%] bg-[#4f95e6]' },
  { name: 'Outubro', rate: '35,3%', bar: 'w-[78.1%] bg-[#4f95e6]' },
  { name: 'Novembro', rate: '45,2%', bar: 'w-full bg-[#bbdefb]' },
];

const IDLE_MONEY = [
  { name: 'Orçamentos abertos', people: 5, cents: 989_000, color: '#64b5f6' },
  { name: 'Pacotes parados', people: 3, cents: 193_000, color: '#b39dff' },
  { name: 'Retornos vencidos', people: 8, cents: 302_000, color: '#ffb74d' },
  { name: 'Sumidos', people: 14, cents: 490_000, color: '#b0bec5' },
];
const IDLE_CENTS = IDLE_MONEY.reduce((sum, { cents }) => sum + cents, 0);
const IDLE_PEOPLE = IDLE_MONEY.reduce((sum, { people }) => sum + people, 0);

function Panel({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-col rounded-3xl border border-white/18 bg-white/4 px-[18px] py-[22px]',
        className,
      )}
    >
      {children}
    </div>
  );
}

function PanelTitle({ children }: { children: ReactNode }) {
  return (
    <h3 className="font-heading text-[19px] font-semibold lg:text-[21px]">
      {children}
    </h3>
  );
}

function Rate({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-0.5 rounded-xl bg-white/7 px-3.5 py-3',
        className,
      )}
    >
      <span className="text-[13px] text-site-on-navy-soft">{label}</span>
      {children}
    </div>
  );
}

function Funnel() {
  return (
    <Panel className="min-w-0 flex-1 gap-[22px] lg:px-8 lg:py-[30px]">
      <div className="flex flex-col gap-1">
        <PanelTitle>O funil de novembro</PanelTitle>
        <span className="text-[14px] text-site-on-navy-soft">
          Cada orçamento conta no mês da avaliação que o gerou.
        </span>
      </div>
      <ol className="flex flex-col gap-[18px]">
        {FUNNEL.map(({ name, count, share, bar, lost, lostColor }, index) => (
          <li key={name} className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <StepNumber onNavy>{index + 1}</StepNumber>
              <span className="flex-none font-heading text-[16px] font-semibold lg:text-[17px]">
                {name}
              </span>
              <span className="ml-auto text-right text-[13px] text-site-on-navy-soft md:hidden">
                {share}
              </span>
            </div>
            <div className="flex items-center gap-3.5 pl-[42px]">
              <div className="h-9 flex-1 overflow-hidden rounded-lg bg-white/8 md:h-11">
                <div
                  className={cn(
                    'flex h-full items-center rounded-lg px-3.5 font-heading text-[18px] font-bold text-site-navy md:text-[22px]',
                    bar,
                  )}
                >
                  {count}
                </div>
              </div>
              <span className="w-[150px] flex-none text-[14px] leading-[1.4] text-site-on-navy-soft max-md:hidden">
                {share}
              </span>
            </div>
            {lost && (
              <p
                className={cn(
                  'ml-[42px] flex items-start gap-2 text-[14px] leading-[1.45]',
                  lostColor,
                )}
              >
                <Icon
                  name="branch"
                  size={16}
                  strokeWidth={2}
                  className="mt-px"
                />
                {lost}
              </p>
            )}
          </li>
        ))}
      </ol>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-[1fr_1fr_1.4fr]">
        <Rate label="De avaliação a aprovado">
          <span className="font-heading text-[24px] font-semibold">45,2%</span>
        </Rate>
        <Rate label="De orçamento a aprovado">
          <span className="font-heading text-[24px] font-semibold">51,9%</span>
        </Rate>
        <Rate label="Por que não fecharam" className="gap-1 max-md:col-span-2">
          <span className="text-[14px] leading-[1.45]">
            Preço (3), vou pensar (1), foi para outra clínica (1) e outro (1).
          </span>
        </Rate>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-[13px] text-site-on-navy-soft">
          De avaliação a aprovado, nos últimos 3 meses
        </span>
        {MONTHS.map(({ name, rate, bar }) => (
          <div key={name} className="flex items-center gap-3 text-[14px]">
            <span className="w-[78px] flex-none">{name}</span>
            <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/8">
              <span className={cn('block h-full rounded-full', bar)} />
            </span>
            <span className="w-[52px] flex-none text-right font-semibold tabular-nums">
              {rate}
            </span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function IdleMoney() {
  return (
    <Panel className="gap-3.5 lg:p-7">
      <div className="flex items-center gap-3">
        <StepNumber onNavy>{4}</StepNumber>
        <PanelTitle>O dinheiro parado de hoje</PanelTitle>
      </div>
      <p className="text-[14px] leading-normal text-site-on-navy-soft">
        O que não fechou vira lista de contato, com o valor estimado em reais.
      </p>
      <div className="flex flex-wrap items-baseline gap-2.5">
        <span className="font-heading text-[34px] leading-none font-semibold tracking-[-1px] tabular-nums lg:text-[42px]">
          {formatMoney(IDLE_CENTS)}
        </span>
        <span className="text-[15px] text-site-on-navy-soft">
          em {IDLE_PEOPLE} pacientes
        </span>
      </div>
      <div
        aria-hidden="true"
        className="flex h-3 gap-[3px] overflow-hidden rounded-full"
      >
        {IDLE_MONEY.map(({ name, cents, color }) => (
          <span key={name} style={{ flex: cents, background: color }} />
        ))}
      </div>
      <ul className="flex flex-col">
        {IDLE_MONEY.map(({ name, people, cents, color }) => (
          <li
            key={name}
            className="flex items-center gap-2.5 border-t border-white/12 py-[9px] text-[15px]"
          >
            <span
              aria-hidden="true"
              className="size-2.5 flex-none rounded-[3px]"
              style={{ background: color }}
            />
            <span className="flex-1">{name}</span>
            <span className="text-[13px] text-site-on-navy-soft">
              {people} pacientes
            </span>
            <span className="w-24 flex-none text-right font-semibold tabular-nums">
              {formatMoney(cents)}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function OneTouch() {
  return (
    <Panel className="gap-3 lg:px-7">
      <div className="flex items-center gap-3">
        <StepNumber onNavy>{5}</StepNumber>
        <PanelTitle>Um toque no WhatsApp</PanelTitle>
      </div>
      <div
        role="img"
        aria-label="Exemplo de item da lista: Débora Matos, limpeza de pele, 2 sessões restantes, R$ 280,00, com o botão do WhatsApp."
        className="flex flex-col gap-1.5 rounded-xl border-l-4 border-l-[#6d28d9] bg-surface px-3.5 py-3 text-foreground"
      >
        <span className="flex items-center gap-2">
          <span className="flex size-7 flex-none items-center justify-center rounded-full bg-[#ede9fe] text-[11px] font-semibold text-[#4a2a7a]">
            DM
          </span>
          <span className="flex-1 text-[15px] font-semibold">Débora Matos</span>
          <span className="font-heading text-[15px] font-semibold">
            {formatMoney(28_000)}
          </span>
        </span>
        <span className="text-[13px] text-site-text">
          Limpeza de pele · 2 sessões restantes
        </span>
        <span className="text-[12.5px] text-[#b42318]">
          Última sessão há 52 dias · pacote vence em 03/01/2027
        </span>
        <span className="inline-flex h-[30px] items-center gap-1.5 self-start rounded-md border border-[#abefc6] bg-[#ecfdf3] px-3 text-[13px] font-medium text-[#14532d]">
          <Icon name="whatsapp" size={14} strokeWidth={2} />
          WhatsApp
        </span>
      </div>
    </Panel>
  );
}

/** O funil das avaliações e o painel de dinheiro parado, com dados de exemplo. */
export function DifferenceSection() {
  return (
    <SiteSection id="diferencial" titleId="h-dif" tone="navy">
      <div className="flex flex-col gap-6 lg:gap-10">
        <SiteHeading
          id="h-dif"
          onNavy
          title="Cada avaliação acompanhada até virar tratamento."
        >
          O funil mostra onde as avaliações param. O painel de dinheiro parado
          junta o que ficou pelo caminho, em reais, com o WhatsApp de cada
          paciente.
        </SiteHeading>
        <p className="text-[14px] text-site-on-navy-soft">
          Exemplo com os dados fictícios da Clínica Modelo: o funil de novembro
          de 2026 e o painel de hoje, 08/12.
        </p>
        <div className="flex flex-col gap-4 xl:flex-row xl:items-stretch xl:gap-6">
          <Funnel />
          <div className="flex flex-col gap-4 xl:w-[440px] xl:flex-none">
            <IdleMoney />
            <OneTouch />
          </div>
        </div>
        <div className="flex flex-col gap-x-5 gap-y-3 md:flex-row md:items-center">
          <TrialLink variant="light" />
          <span className="text-[15px] text-site-on-navy">
            O funil e o dinheiro parado estão em todos os planos.
          </span>
        </div>
      </div>
    </SiteSection>
  );
}
