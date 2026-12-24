import type { BillingCycle } from '@/lib/plan/plan-prices';
import type { ClinicSituation, ListView } from '@/lib/session/session-api';
import { CYCLE_LABELS, SITUATION_NAMES } from './clinic-texts';
import type { ClinicSort, ClinicsQuery } from './clinics-api';
import { SEARCH_PARAM } from './paths';

/** Quantas clínicas cada "Carregar mais" traz. */
export const LIST_STEP = 20;

/** O maior pedido que a API aceita. */
const MAX_LIMIT = 1000;

export interface ClinicsFilters {
  situation: '' | ClinicSituation;
  cycle: '' | BillingCycle;
  search: string;
  sort: ClinicSort;
  dir: 'asc' | 'desc';
}

const DEFAULT_ORDER = { sort: 'action', dir: 'asc' } as const;

export const NO_FILTERS = { situation: '', cycle: '', search: '' } as const;

/** As ordens prontas do campo "Ordenar". */
export const ORDERS = {
  action: DEFAULT_ORDER,
  name: { sort: 'name', dir: 'asc' },
  newest: { sort: 'createdAt', dir: 'desc' },
} as const;

export type ListOrder = keyof typeof ORDERS | 'table';

/** A ordem escolhida, ou a de uma coluna da tabela. */
export function orderOf({
  sort,
  dir,
}: Pick<ClinicsFilters, 'sort' | 'dir'>): ListOrder {
  const known = (Object.keys(ORDERS) as (keyof typeof ORDERS)[]).find(
    (name) => ORDERS[name].sort === sort && ORDERS[name].dir === dir,
  );
  return known ?? 'table';
}

const SORTS: ClinicSort[] = [
  'action',
  'name',
  'situation',
  'cycle',
  'seats',
  'createdAt',
  'lastActivityAt',
];

/** Os filtros do endereço. O que não existe fica de fora. */
export function readFilters(query: string): ClinicsFilters {
  const params = new URLSearchParams(query);
  const situation = params.get('situacao') ?? '';
  const cycle = params.get('ciclo') ?? '';
  const [sort, dir] = (params.get('ordem') ?? '').split('.');
  const isSort = SORTS.includes(sort as ClinicSort) && sort !== 'action';
  return {
    situation:
      situation in SITUATION_NAMES ? (situation as ClinicSituation) : '',
    cycle: cycle in CYCLE_LABELS ? (cycle as BillingCycle) : '',
    search: (params.get(SEARCH_PARAM) ?? '').slice(0, 100),
    ...(isSort
      ? { sort: sort as ClinicSort, dir: dir === 'desc' ? 'desc' : 'asc' }
      : DEFAULT_ORDER),
  };
}

export function filtersToParams(filters: ClinicsFilters): string {
  const { situation, cycle, search, sort, dir } = filters;
  const params = new URLSearchParams();
  if (situation) params.set('situacao', situation);
  if (cycle) params.set('ciclo', cycle);
  if (search.trim()) params.set(SEARCH_PARAM, search.trim());
  if (sort !== 'action') params.set('ordem', `${sort}.${dir}`);
  return params.toString();
}

/** Se há algo a limpar. A ordem não conta. */
export const hasFilters = ({
  situation,
  cycle,
  search,
}: ClinicsFilters): boolean =>
  situation !== '' || cycle !== '' || search !== '';

export function toQuery(
  { situation, cycle, search, sort, dir }: ClinicsFilters,
  limit: number,
): ClinicsQuery {
  const text = search.trim();
  return {
    ...(situation && { situation }),
    ...(cycle && { cycle }),
    ...(text && { search: text }),
    sort,
    dir,
    limit: Math.min(limit, MAX_LIMIT),
  };
}

/** As duas formas de ver uma lista. */
export const LIST_VIEWS = [
  { value: 'CARDS', label: 'Cartões' },
  { value: 'TABLE', label: 'Tabela' },
] as const satisfies readonly { value: ListView; label: string }[];
