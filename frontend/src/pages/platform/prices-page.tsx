import { LoadFailure } from '@/components/ui/load-failure';
import { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { DataTable } from '@/components/data-table/data-table';
import { MoneyField, TextField } from '@/components/form/text-fields';
import { Button } from '@/components/ui/button';
import { SectionCard, SoonText } from '@/components/ui/section-card';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { StatusTag } from '@/components/ui/status-tag';
import { UnsavedGuard } from '@/components/ui/unsaved-guard';
import { useNotify } from '@/hooks/use-notify';
import { useToastLift } from '@/hooks/use-toast-lift';
import { formatDate, formatMoney } from '@/lib/format/format';
import { cyclePrices } from '@/lib/plan/plan-prices';
import { useIsSuperAdmin } from '@/lib/platform/platform-access';
import { platformDate, platformDay } from '@/lib/platform/platform-days';
import {
  comparePrices,
  formOf,
  PRICE_STATUS,
  priceDates,
  priceEdits,
  priceExamples,
  priceLine,
  priceProblem,
  toNewTable,
} from '@/lib/platform/price-texts';
import type { PriceForm } from '@/lib/platform/price-texts';
import type { PlatformPrices, PriceTableView } from '@/lib/platform/prices-api';
import { usePlatformPrices } from '@/lib/platform/use-platform';
import { cn } from '@/lib/utils';
import { PlaceholderPage } from '@/pages/placeholder-page';
import { PageIntro } from './platform-parts';
import { CancelPricesDialog, ReviewPricesDialog } from './price-dialogs';
import { useDialog } from '@/hooks/use-dialog';

function CurrentTable({
  table,
  existingStillOn,
}: {
  table: PriceTableView;
  /** A tabela das clínicas atuais, enquanto a data delas não chega. */
  existingStillOn: PriceTableView | null;
}) {
  const [, semiannual, annual] = cyclePrices(table, 1);
  const since = `Desde ${platformDate(table.validFrom)} para clínicas novas`;
  const boxes = [
    {
      label: 'Valor base',
      value: formatMoney(table.baseMonthlyCents),
      detail: 'com 1 vaga',
    },
    {
      label: 'Por vaga a mais',
      value: formatMoney(table.seatMonthlyCents),
      detail: 'por mês, sem desconto de ciclo',
    },
    {
      label: 'Semestral',
      value: `−${table.semiannualDiscountPct}%`,
      detail: `No valor base: ${formatMoney(semiannual.monthlyCents)} por mês`,
    },
    {
      label: 'Anual',
      value: `−${table.annualDiscountPct}%`,
      detail: `No valor base: ${formatMoney(annual.monthlyCents)} por mês`,
    },
  ];
  return (
    <SectionCard
      icon="tag"
      title={`Tabela em vigor: Tabela ${table.number}`}
      subtitle={
        existingStillOn
          ? `${since}. As atuais ainda pagam a Tabela ${existingStillOn.number}.`
          : table.existingClinicsFrom
            ? `${since} e desde ${platformDate(table.existingClinicsFrom)} para as atuais.`
            : `${since}.`
      }
    >
      <dl className="grid grid-cols-1 gap-3 @min-[480px]:grid-cols-2 @min-[960px]:grid-cols-4">
        {boxes.map(({ label, value, detail }) => (
          <div
            key={label}
            className="flex flex-col gap-0.5 rounded-xl border border-surface-border bg-surface-raised px-3.5 py-3"
          >
            <dt className="text-[13px] text-subtle">{label}</dt>
            <dd className="font-heading text-xl leading-tight font-semibold">
              {value}
            </dd>
            <dd className="text-xs leading-[1.4] text-subtle">{detail}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm leading-normal">
        Exemplos por mês, no mensal: {priceExamples(table)}.
      </p>
    </SectionCard>
  );
}

function ScheduledChange({
  change: { table, replaces, canCancel },
  today,
}: {
  change: NonNullable<PlatformPrices['change']>;
  today: string;
}) {
  const dialog = useDialog();
  const name = `Tabela ${table.number}`;
  const steps = [
    {
      at: platformDay(table.createdAt),
      title: 'Aviso às clínicas atuais',
      text: 'Por e-mail e no sino, com o preço novo e a data.',
    },
    {
      at: platformDay(table.validFrom),
      title: 'Clínicas novas',
      text: `Quem assinar a partir desta data já paga a ${name}.`,
    },
    ...(table.existingClinicsFrom
      ? [
          {
            at: platformDay(table.existingClinicsFrom),
            title: 'Clínicas atuais',
            text: 'As faturas mensais passam a sair com o preço novo.',
          },
        ]
      : []),
  ];
  return (
    <SectionCard
      icon="calendar"
      title={`Mudança agendada: ${name}`}
      subtitle={
        canCancel
          ? 'Para mudar os valores, cancele esta mudança e prepare outra.'
          : 'Já começou para as clínicas novas, então não dá mais para cancelar. Para mudar os valores, prepare outra tabela.'
      }
      action={
        canCancel && (
          <Button
            variant="secondary"
            size="sm"
            className="max-md:h-11"
            onClick={() => dialog.show(true)}
          >
            Cancelar a mudança
          </Button>
        )
      }
    >
      <ol className="grid grid-cols-1 gap-3 @min-[720px]:grid-cols-3">
        {steps.map(({ at, title, text }) => {
          const done = at <= today;
          return (
            <li
              key={title}
              className={cn(
                'flex flex-col gap-0.5 border-l-4 pl-3 text-sm leading-[1.45]',
                done ? 'border-success' : 'border-brand',
              )}
            >
              <span className="text-[13px] text-subtle">
                {at === today && 'Hoje, '}
                {formatDate(at)}
                {done && <span className="sr-only">, feito</span>}
              </span>
              <strong className="font-semibold">{title}</strong>
              <span className="text-[13px] text-subtle">{text}</span>
            </li>
          );
        })}
      </ol>
      <div className="-mx-4 border-y border-overlay-divider md:-mx-5">
        <DataTable
          caption={`Tabela ${replaces.number} e ${name}`}
          fixedOrder
          rows={comparePrices(replaces, table)}
          rowKey={({ label }) => label}
          minWidth={520}
          empty={null}
          columns={[
            {
              id: 'label',
              header: 'Valor',
              width: '37%',
              cell: ({ label }) => label,
              sortValue: ({ label }) => label,
            },
            {
              id: 'before',
              header: `Tabela ${replaces.number}`,
              align: 'right',
              cell: ({ before }) => before,
              sortValue: ({ before }) => before,
            },
            {
              id: 'after',
              header: name,
              align: 'right',
              cell: ({ after }) => <strong>{after}</strong>,
              sortValue: ({ after }) => after,
            },
            {
              id: 'difference',
              header: 'Diferença',
              align: 'right',
              cell: ({ difference }) => difference,
              sortValue: ({ difference }) => difference,
            },
          ]}
        />
      </div>
      <p className="text-[13px] leading-[1.45] text-subtle">
        Ciclos semestrais e anuais já pagos não mudam: o preço novo vale na
        renovação. Descontos de clínica e cupons continuam valendo.
      </p>
      {dialog.round > 0 && (
        <CancelPricesDialog
          key={dialog.round}
          {...dialog.props}
          {...{ table, replaces }}
        />
      )}
    </SectionCard>
  );
}

/** A barra presa embaixo, com o que falta para salvar. */
function SaveBar({
  count,
  problem,
  onDiscard,
  onReview,
}: {
  count: number;
  problem: string;
  onDiscard: () => void;
  onReview: () => void;
}) {
  const ref = useToastLift();
  const problemId = useId();
  return (
    <div
      ref={ref}
      role="region"
      aria-label="Alterações não salvas"
      className="sticky bottom-[76px] z-10 flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-2xl bg-surface-inverse px-4 py-3 text-toast-foreground shadow-toast md:bottom-3"
    >
      <span className="flex min-w-0 flex-[1_1_260px] flex-col gap-0.5">
        <strong className="text-sm font-semibold">
          {count === 1
            ? '1 alteração não salva'
            : `${count} alterações não salvas`}{' '}
          · antes de salvar, veja o que muda
        </strong>
        <span
          id={problemId}
          role="status"
          className="text-[13px] leading-[1.4] opacity-90 empty:hidden"
        >
          {problem}
        </span>
      </span>
      <button
        type="button"
        onClick={onDiscard}
        className="inline-flex h-9 items-center rounded-[9px] border border-toast-foreground/40 px-3 text-[13px] font-medium outline-offset-2 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-toast-action max-md:h-11"
      >
        Descartar
      </button>
      <Button
        size="md"
        className="max-md:h-11"
        aria-describedby={problem ? problemId : undefined}
        disabled={problem !== ''}
        onClick={onReview}
      >
        Ver o que muda e salvar
      </Button>
    </div>
  );
}

function NextTable({ prices }: { prices: PlatformPrices }) {
  const notify = useNotify();
  const [initial] = useState(() => formOf(prices.current));
  const form = useForm<PriceForm>({ defaultValues: initial });
  const { control } = form;
  // Todos os campos têm um valor desde o começo.
  const values = useWatch({ control }) as PriceForm;
  const edits = priceEdits(initial, values);
  const problem = priceProblem(values, prices);
  const hasValues =
    values.baseMonthlyCents !== null && values.seatMonthlyCents !== null;
  const review = useDialog();
  const [saving, setSaving] = useState(false);

  return (
    <>
      <SectionCard
        icon="pencil"
        title="Preparar a próxima tabela"
        subtitle="Mude os valores e escolha as datas. Nada muda até você salvar e ver o que acontece."
      >
        <div className="grid grid-cols-1 gap-4 @min-[560px]:grid-cols-2 @min-[960px]:grid-cols-4">
          <MoneyField
            control={control}
            name="baseMonthlyCents"
            label="Valor base (R$)"
            hint="Já inclui 1 vaga."
          />
          <MoneyField
            control={control}
            name="seatMonthlyCents"
            label="Por vaga a mais (R$)"
          />
          <TextField
            control={control}
            name="semiannualDiscountPct"
            label="Desconto semestral (%)"
            inputMode="numeric"
            maxLength={2}
            autoComplete="off"
          />
          <TextField
            control={control}
            name="annualDiscountPct"
            label="Desconto anual (%)"
            inputMode="numeric"
            maxLength={2}
            autoComplete="off"
          />
        </div>
        <div className="grid grid-cols-1 gap-4 @min-[560px]:grid-cols-2">
          <TextField
            control={control}
            name="newClinicsFrom"
            type="date"
            min={prices.today}
            label="Clínicas novas pagam a partir de"
            hint="Pode ser hoje."
          />
          <TextField
            control={control}
            name="existingClinicsFrom"
            type="date"
            min={prices.earliestExistingFrom}
            label="Clínicas atuais pagam a partir de"
            hint={`Pelo menos 30 dias depois do aviso, que sai no dia em que você salva: ${formatDate(prices.earliestExistingFrom)} ou depois.`}
          />
        </div>
        <p className="text-sm leading-normal">
          <strong className="font-semibold">Prévia por mês, no mensal: </strong>
          {hasValues
            ? `${priceExamples(toNewTable(values))}.`
            : 'preencha os valores para ver a prévia.'}
        </p>
      </SectionCard>
      {edits.length > 0 && (
        <SaveBar
          count={edits.length}
          problem={problem}
          onDiscard={() => {
            form.reset(initial);
            notify.info('Alterações descartadas.');
          }}
          onReview={() => review.show(true)}
        />
      )}
      {edits.length > 0 && !saving && (
        <UnsavedGuard
          asking={false}
          busy={false}
          onDiscard={() => form.reset(initial)}
          onKeepEditing={() => undefined}
        />
      )}
      {review.round > 0 && (
        <ReviewPricesDialog
          key={review.round}
          {...review.props}
          prices={prices}
          before={initial}
          after={values}
          onSaved={() => form.reset(initial)}
          onBusyChange={setSaving}
        />
      )}
    </>
  );
}

function History({ tables }: { tables: PriceTableView[] }) {
  return (
    <SectionCard
      icon="clock"
      title="Histórico das tabelas"
      subtitle="Cada mudança fica também na auditoria da plataforma."
    >
      <ul className="flex flex-col">
        {tables.map((table) => {
          const { label, tone } = PRICE_STATUS[table.status];
          return (
            <li
              key={table.id}
              className="flex flex-wrap items-start gap-x-4 gap-y-1.5 border-b border-overlay-divider py-3 text-sm leading-[1.45] last:border-b-0"
            >
              <strong className="w-[76px] flex-none font-semibold">
                Tabela {table.number}
              </strong>
              <span className="flex min-w-0 flex-1 basis-64 flex-col gap-0.5">
                {priceLine(table)}
                <span className="text-[13px] text-subtle">
                  {priceDates(table)}
                </span>
              </span>
              <StatusTag tone={tone}>{label}</StatusTag>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}

function Prices({ prices }: { prices: PlatformPrices }) {
  const { current, change, canPrepare, today, history } = prices;
  // A tabela nova já vale para as clínicas novas, e ainda não para as atuais.
  const existingStillOn =
    change && change.table.id === current?.id ? change.replaces : null;
  return (
    <>
      {current ? (
        <CurrentTable table={current} existingStillOn={existingStillOn} />
      ) : (
        <SectionCard icon="tag" title="Nenhuma tabela em vigor">
          <p className="text-sm text-subtle">
            Ainda não há preço valendo para as clínicas novas.
          </p>
        </SectionCard>
      )}
      {change && <ScheduledChange change={change} today={today} />}
      {canPrepare && <NextTable key={current?.id ?? 'none'} prices={prices} />}
      <SectionCard
        icon="plus"
        title="Adicionais"
        subtitle="Pagos à parte. Aparecem em Meu plano para contratar quando existirem."
        soon
      >
        <SoonText />
      </SectionCard>
      <SectionCard
        icon="image"
        title="Espaço para fotos"
        subtitle="Espaço de cada clínica para fotos de pacientes, termos assinados, logo, capa e fotos de perfil. Cresce com as vagas."
        soon
      >
        <SoonText />
      </SectionCard>
      <SectionCard
        icon="pix"
        title="Instruções de pagamento"
        subtitle="Aparecem em Meu plano e em cada fatura."
        soon
      >
        <SoonText />
      </SectionCard>
      <History tables={history} />
    </>
  );
}

function PricesArea() {
  const query = usePlatformPrices();
  return (
    <div className="@container flex min-w-0 flex-col gap-4">
      <PageIntro title="Planos e preços">
        Um plano só, com todos os recursos: valor base, que já inclui 1 vaga,
        mais um valor por vaga a mais.
      </PageIntro>
      {query.data ? (
        <Prices prices={query.data} />
      ) : query.isError ? (
        <LoadFailure query={query} />
      ) : (
        <>
          <LoadingLabel />
          <Skeleton className="h-[420px] rounded-[14px] md:h-[210px]" />
          <Skeleton className="h-[560px] rounded-[14px] md:h-[340px]" />
        </>
      )}
    </div>
  );
}

/** Plataforma › Financeiro › Planos e preços. Só do super admin. */
export function PricesPage() {
  return useIsSuperAdmin() ? <PricesArea /> : <PlaceholderPage missing />;
}
