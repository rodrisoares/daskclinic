import type { Sort } from '@/components/data-table/sort';
import type {
  Origin,
  PatientSituation,
  PatientSort,
  PatientsQuery,
} from './patients-api';

/** O que a lista mostra. */
export interface PatientFilters {
  search: string;
  situation: PatientSituation;
  incomplete: boolean;
  birthdays: boolean;
  origin: Origin | '';
  /** O id de uma etiqueta, ou a que o sistema põe. */
  tag: string;
  sort: Sort;
  page: number;
}

/** A etiqueta "Não quer promoções", que não é da clínica. */
export const NO_PROMOTIONS_TAG = 'no-promotions';

export const NO_FILTERS: PatientFilters = {
  search: '',
  situation: 'ACTIVE',
  incomplete: false,
  birthdays: false,
  origin: '',
  tag: '',
  sort: { column: 'name', direction: 'asc' },
  page: 1,
};

/**
 * O que acompanha o endereço da lista, sem aparecer nele: o nome e o CPF de uma
 * busca não ficam no histórico do navegador.
 */
export interface PatientsState {
  filters?: Partial<PatientFilters>;
  /** A própria lista trocou o estado: ela não recomeça. */
  fromList?: true;
  /** Abre a janela do cadastro. */
  newPatient?: true;
}

export const hasFilters = ({
  search,
  situation,
  incomplete,
  birthdays,
  origin,
  tag,
}: PatientFilters): boolean =>
  search.trim() !== '' ||
  situation !== NO_FILTERS.situation ||
  incomplete ||
  birthdays ||
  origin !== '' ||
  tag !== '';

const API_SORTS: ReadonlySet<string> = new Set<PatientSort>([
  ...(['name', 'phone', 'cpf', 'age', 'origin', 'tags'] as const),
  ...(['createdAt', 'missing'] as const),
]);

/** A coluna que ainda não tem dados fica na ordem do nome. */
const apiSort = ({ column, direction }: Sort) =>
  API_SORTS.has(column)
    ? { sort: column as PatientSort, direction }
    : { sort: 'name' as const, direction: 'asc' as const };

export function toQuery(filters: PatientFilters): PatientsQuery {
  const { search, situation, incomplete, birthdays, origin, tag } = filters;
  return {
    ...(search.trim() && { search: search.trim() }),
    situation,
    ...(incomplete && { incomplete }),
    ...(birthdays && { birthdays }),
    ...(origin && { origin }),
    ...(tag === NO_PROMOTIONS_TAG
      ? { noPromotions: true as const }
      : tag && { tagId: tag }),
    ...apiSort(filters.sort),
    page: filters.page,
  };
}

const ORDER_TEXTS: Record<string, [asc: string, desc: string]> = {
  name: ['nome, de A a Z', 'nome, de Z a A'],
  phone: ['celular, crescente', 'celular, decrescente'],
  cpf: ['CPF, crescente', 'CPF, decrescente'],
  age: [
    'idade, do mais novo ao mais velho',
    'idade, do mais velho ao mais novo',
  ],
  origin: ['origem, de A a Z', 'origem, de Z a A'],
  tags: ['etiquetas, de A a Z', 'etiquetas, de Z a A'],
};

/** "Ordem: nome, de A a Z". */
export const orderText = ({ column, direction }: Sort): string =>
  `Ordem: ${(ORDER_TEXTS[column] ?? ORDER_TEXTS.name)[direction === 'asc' ? 0 : 1]}`;
