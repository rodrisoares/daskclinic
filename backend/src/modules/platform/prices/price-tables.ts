export type PriceTableStatus = 'SCHEDULED' | 'IN_FORCE' | 'ENDED' | 'CANCELED';

export interface PriceTableDates {
  number: number;
  /** A partir de quando vale para as clínicas novas. */
  validFrom: Date;
  /** E para as que já existem. A primeira tabela não tem. */
  existingClinicsFrom: Date | null;
  createdAt: Date;
  canceledAt: Date | null;
}

export interface PriceTimeline<T> {
  /** A que vale para as clínicas novas. */
  current: T | null;
  /** A mudança que ainda não chegou a todas. */
  change: { table: T; replaces: T; canCancel: boolean } | null;
  /** Só uma tabela por vez pode estar à espera de começar. */
  canPrepare: boolean;
  statusOf: (table: T) => PriceTableStatus;
}

/** A primeira data em que a tabela vale para alguém. */
const startOf = ({ validFrom, existingClinicsFrom }: PriceTableDates): Date =>
  existingClinicsFrom && existingClinicsFrom < validFrom
    ? existingClinicsFrom
    : validFrom;

export const canCancel = (table: PriceTableDates, now: Date): boolean =>
  !table.canceledAt && startOf(table) > now;

/** Onde cada tabela está no tempo. */
export function priceTimeline<T extends PriceTableDates>(
  tables: readonly T[],
  now: Date,
): PriceTimeline<T> {
  const valid = tables
    .filter(({ canceledAt }) => !canceledAt)
    .sort((a, b) => b.number - a.number);
  // A mesma ordem do `PricesService`, que é quem dá o preço ao cadastro.
  const [current = null] = valid
    .filter(({ validFrom }) => validFrom <= now)
    .sort(
      (a, b) =>
        b.validFrom.getTime() - a.validFrom.getTime() ||
        b.createdAt.getTime() - a.createdAt.getTime(),
    );
  const [newest, replaces] = valid;
  const isChanging =
    newest !== undefined &&
    replaces !== undefined &&
    (newest.validFrom > now ||
      (newest.existingClinicsFrom !== null &&
        newest.existingClinicsFrom > now));
  const change = isChanging
    ? { table: newest, replaces, canCancel: canCancel(newest, now) }
    : null;
  return {
    current,
    change,
    canPrepare: !valid.some(({ validFrom }) => validFrom > now),
    statusOf: (table) => {
      if (table.canceledAt) return 'CANCELED';
      // Até a data das clínicas atuais, a anterior ainda vale para elas.
      if (table === current || table === change?.replaces) return 'IN_FORCE';
      return table.validFrom > now ? 'SCHEDULED' : 'ENDED';
    },
  };
}
