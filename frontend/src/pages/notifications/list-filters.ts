import type {
  ListFilters,
  NotificationTab,
} from '@/lib/notifications/notifications-api';

export interface Filters {
  search: string;
  from: string;
  to: string;
  /** Vazio: todos os tipos. */
  category: string;
}

export const NO_FILTERS: Filters = {
  search: '',
  from: '',
  to: '',
  category: '',
};

export const hasFilters = ({ search, from, to, category }: Filters): boolean =>
  Boolean(search.trim() || from || to || category);

/** Um período ao contrário não filtra: a tela avisa. */
export const isPeriodInverted = ({ from, to }: Filters): boolean =>
  Boolean(from && to && from > to);

export const tabId = (key: NotificationTab) => `aba-${key}`;
export const PANEL_ID = 'painel-de-avisos';

/** Depois de uma ação, a linha some: o foco vai para a aba. */
export const focusTab = (key: NotificationTab) =>
  document.getElementById(tabId(key))?.focus();

/** O que vai no pedido: só os filtros que valem. */
export function toRequest(
  tab: NotificationTab,
  filters: Filters,
  page: number,
): ListFilters {
  const search = filters.search.trim();
  const period = !isPeriodInverted(filters);
  return {
    tab,
    page,
    ...(search && { search }),
    ...(filters.category && { category: filters.category }),
    ...(period && filters.from && { from: filters.from }),
    ...(period && filters.to && { to: filters.to }),
  };
}
