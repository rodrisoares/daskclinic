import type { TagTone } from '@/components/ui/status-tag';
import { formatDate, formatMoney } from '@/lib/format/format';
import { cyclePrices, seatsText } from '@/lib/plan/plan-prices';
import type { PriceTable } from '@/lib/plan/plan-prices';
import { platformDate } from './platform-days';
import type {
  NewPriceTable,
  PlatformPrices,
  PriceTableView,
} from './prices-api';

/** O formulário da próxima tabela. O dinheiro fica em centavos. */
export type PriceForm = {
  baseMonthlyCents: number | null;
  seatMonthlyCents: number | null;
  semiannualDiscountPct: string;
  annualDiscountPct: string;
  newClinicsFrom: string;
  existingClinicsFrom: string;
};

/** Os valores de agora, ou em branco sem nenhuma tabela. */
export const formOf = (table: PriceTable | null): PriceForm => ({
  baseMonthlyCents: table?.baseMonthlyCents ?? null,
  seatMonthlyCents: table?.seatMonthlyCents ?? null,
  semiannualDiscountPct: String(table?.semiannualDiscountPct ?? ''),
  annualDiscountPct: String(table?.annualDiscountPct ?? ''),
  newClinicsFrom: '',
  existingClinicsFrom: '',
});

const isPct = (text: string) => /^\d{1,2}$/.test(text);

/** O que falta para salvar, ou vazio. */
export function priceProblem(
  form: PriceForm,
  { today, earliestExistingFrom }: PlatformPrices,
): string {
  if (!form.baseMonthlyCents || !form.seatMonthlyCents) {
    return 'Preencha o valor base e o valor por vaga.';
  }
  if (!isPct(form.semiannualDiscountPct) || !isPct(form.annualDiscountPct)) {
    return 'Os descontos de ciclo precisam ficar entre 0 e 99%.';
  }
  if (!form.newClinicsFrom || !form.existingClinicsFrom) {
    return 'Escolha as duas datas: clínicas novas e clínicas atuais.';
  }
  if (form.newClinicsFrom < today) {
    return 'A data das clínicas novas não pode ser antes de hoje.';
  }
  if (form.existingClinicsFrom < earliestExistingFrom) {
    return `As clínicas atuais precisam de 30 dias de aviso: escolha ${formatDate(earliestExistingFrom)} ou depois.`;
  }
  return '';
}

/** O pedido, de um formulário sem problema. */
export const toNewTable = (form: PriceForm): NewPriceTable => ({
  baseMonthlyCents: form.baseMonthlyCents ?? 0,
  seatMonthlyCents: form.seatMonthlyCents ?? 0,
  semiannualDiscountPct: Number(form.semiannualDiscountPct),
  annualDiscountPct: Number(form.annualDiscountPct),
  newClinicsFrom: form.newClinicsFrom,
  existingClinicsFrom: form.existingClinicsFrom,
});

export interface PriceEdit {
  label: string;
  from: string;
  to: string;
}

/** O que mudou no formulário, com o antes e o depois. */
export function priceEdits(before: PriceForm, after: PriceForm): PriceEdit[] {
  const money = (cents: number | null) =>
    cents === null ? 'vazio' : formatMoney(cents);
  const pct = (text: string) => (text ? `${text}%` : 'vazio');
  const day = (text: string) => (text ? formatDate(text) : 'sem data');
  const rows = [
    ['Valor base', 'baseMonthlyCents', money],
    ['Por vaga a mais', 'seatMonthlyCents', money],
    ['Desconto semestral', 'semiannualDiscountPct', pct],
    ['Desconto anual', 'annualDiscountPct', pct],
    ['Clínicas novas a partir de', 'newClinicsFrom', day],
    ['Clínicas atuais a partir de', 'existingClinicsFrom', day],
  ] as const;
  return rows.flatMap(([label, name, show]) =>
    before[name] === after[name]
      ? []
      : [
          {
            label,
            from: (show as (value: unknown) => string)(before[name]),
            to: (show as (value: unknown) => string)(after[name]),
          },
        ],
  );
}

/** O preço por mês, no ciclo mensal. */
export const monthlyFor = (table: PriceTable, seats: number): number =>
  cyclePrices(table, seats)[0].monthlyCents;

/** "1 vaga R$ 79,90 · 3 vagas R$ 125,70 · 5 vagas R$ 171,50" */
export const priceExamples = (table: PriceTable): string =>
  [1, 3, 5]
    .map(
      (seats) => `${seatsText(seats)} ${formatMoney(monthlyFor(table, seats))}`,
    )
    .join(' · ');

export interface PriceComparison {
  label: string;
  before: string;
  after: string;
  difference: string;
}

/** A tabela de agora e a próxima, linha a linha. */
export function comparePrices(
  before: PriceTable,
  after: PriceTable,
): PriceComparison[] {
  const row = (
    label: string,
    a: number,
    b: number,
    show: (value: number) => string,
    showGap: (value: number) => string = show,
  ): PriceComparison => ({
    label,
    before: show(a),
    after: show(b),
    difference:
      a === b ? 'igual' : `${b > a ? '+' : '−'}${showGap(Math.abs(b - a))}`,
  });
  const pct = (value: number) => `${value}%`;
  const points = (value: number) =>
    `${value} ${value === 1 ? 'ponto' : 'pontos'}`;
  return [
    row(
      'Valor base, com 1 vaga',
      before.baseMonthlyCents,
      after.baseMonthlyCents,
      formatMoney,
    ),
    row(
      'Por vaga a mais',
      before.seatMonthlyCents,
      after.seatMonthlyCents,
      formatMoney,
    ),
    row(
      'Desconto semestral',
      before.semiannualDiscountPct,
      after.semiannualDiscountPct,
      pct,
      points,
    ),
    row(
      'Desconto anual',
      before.annualDiscountPct,
      after.annualDiscountPct,
      pct,
      points,
    ),
    row(
      'Exemplo: 3 vagas, mensal',
      monthlyFor(before, 3),
      monthlyFor(after, 3),
      formatMoney,
    ),
  ];
}

export const PRICE_STATUS: Record<
  PriceTableView['status'],
  { label: string; tone: TagTone }
> = {
  SCHEDULED: { label: 'Agendada', tone: 'info' },
  IN_FORCE: { label: 'Em vigor', tone: 'success' },
  ENDED: { label: 'Encerrada', tone: 'neutral' },
  CANCELED: { label: 'Cancelada', tone: 'neutral' },
};

/** Os valores de uma tabela numa linha, para o histórico. */
export const priceLine = (table: PriceTable): string =>
  `${formatMoney(table.baseMonthlyCents)} + ${formatMoney(table.seatMonthlyCents)} por vaga a mais · semestral −${table.semiannualDiscountPct}% · anual −${table.annualDiscountPct}%, só no valor base`;

/** Quando ela vale, ou quando foi cancelada. */
export function priceDates(table: PriceTableView): string {
  const { status, validFrom, existingClinicsFrom, createdAt } = table;
  if (status === 'CANCELED') {
    const by = table.canceledByName ? ` por ${table.canceledByName}` : '';
    return `Cancelada${table.canceledAt ? ` em ${platformDate(table.canceledAt)}` : ''}${by}, antes de começar`;
  }
  const since = status === 'SCHEDULED' ? 'a partir de' : 'desde';
  return [
    `Novas ${since} ${platformDate(validFrom)}`,
    existingClinicsFrom &&
      `atuais a partir de ${platformDate(existingClinicsFrom)}`,
    `criada em ${platformDate(createdAt)}${table.createdByName ? ` por ${table.createdByName}` : ''}`,
  ]
    .filter(Boolean)
    .join(' · ');
}
