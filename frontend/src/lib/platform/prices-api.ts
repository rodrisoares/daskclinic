import { api } from '@/lib/api/client';
import type { PriceTable } from '@/lib/plan/plan-prices';

export interface PriceTableView extends PriceTable {
  id: string;
  number: number;
  /** Quando começa para as clínicas novas. */
  validFrom: string;
  /** Quando começa para as que já existem. */
  existingClinicsFrom: string | null;
  createdAt: string;
  createdByName: string | null;
  canceledAt: string | null;
  canceledByName: string | null;
  status: 'SCHEDULED' | 'IN_FORCE' | 'ENDED' | 'CANCELED';
}

export interface PlatformPrices {
  /** A que vale para as clínicas novas. Vazia se nenhuma começou. */
  current: PriceTableView | null;
  /** Fica até passar a data das clínicas atuais. */
  change: {
    table: PriceTableView;
    replaces: PriceTableView;
    canCancel: boolean;
  } | null;
  /** Falso com uma tabela que ainda não começou. */
  canPrepare: boolean;
  /** O primeiro dia que as clínicas atuais aceitam: "aaaa-mm-dd". */
  earliestExistingFrom: string;
  today: string;
  /** Todas, a mais nova primeiro. */
  history: PriceTableView[];
}

export interface NewPriceTable extends PriceTable {
  newClinicsFrom: string;
  existingClinicsFrom: string;
}

export const PLATFORM_PRICES_KEY = ['platform', 'prices'];

/** A tabela de preços. Só do super admin. */
export const platformPricesApi = {
  view: (signal?: AbortSignal) =>
    api.get<PlatformPrices>('/platform/prices', { signal }),
  schedule: (table: NewPriceTable) =>
    api.post<PlatformPrices>('/platform/prices', table),
  cancel: (id: string, password: string) =>
    api.post<PlatformPrices>(
      `/platform/prices/${encodeURIComponent(id)}/cancel`,
      { password },
    ),
};
