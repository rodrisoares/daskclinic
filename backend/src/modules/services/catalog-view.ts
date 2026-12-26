import type { Prisma } from '@prisma/client';
import { type ProtocolStep, storedSteps } from './protocol';
import { SERVICE_FIELDS, type ServiceFields } from './service-fields';
import { type ServiceUsage, usageOf } from './service-usage';

export interface ServiceListItem extends Omit<
  ServiceFields,
  'preInstructions' | 'postInstructions'
> {
  id: string;
  deactivatedAt: Date | null;
  usage: ServiceUsage;
}

export interface ServicesView {
  /** Sempre as 5, na ordem fixa. */
  categories: { id: string; name: string }[];
  /** Ativos e inativos, por nome. */
  services: ServiceListItem[];
}

export interface ServiceView extends ServiceListItem {
  preInstructions: string | null;
  postInstructions: string | null;
  /** `null`: a clínica não escreveu. */
  protocol: {
    steps: ProtocolStep[];
    updatedAt: Date;
    /** `null`: foi pelo acesso de suporte. */
    updatedByName: string | null;
  } | null;
}

const { preInstructions, postInstructions, ...inList } = SERVICE_FIELDS;
export const LIST_ITEM = { id: true, ...inList, deactivatedAt: true } as const;
export const WHOLE_SERVICE = {
  ...{ ...LIST_ITEM, preInstructions, postInstructions },
  ...{ protocolSteps: true, protocolUpdatedAt: true },
  protocolUpdatedBy: { select: { name: true } },
} as const;

type Row = Prisma.ServiceGetPayload<{ select: typeof LIST_ITEM }>;
type WholeRow = Prisma.ServiceGetPayload<{ select: typeof WHOLE_SERVICE }>;

export const listItem = (row: Row): ServiceListItem => ({
  ...{ id: row.id, name: row.name, categoryId: row.categoryId },
  ...{ kind: row.kind, consultationKind: row.consultationKind },
  ...{ durationMinutes: row.durationMinutes, priceCents: row.priceCents },
  ...{ color: row.color, prepMinutes: row.prepMinutes },
  waitStartMinutes: row.waitStartMinutes,
  waitDurationMinutes: row.waitDurationMinutes,
  ...{ showOnline: row.showOnline, showPriceOnline: row.showPriceOnline },
  returnAfterDays: row.returnAfterDays,
  suggestedSessions: row.suggestedSessions,
  ...{ isActive: row.isActive, deactivatedAt: row.deactivatedAt },
  usage: usageOf(row.id),
});

export const wholeService = (row: WholeRow): ServiceView => ({
  ...listItem(row),
  preInstructions: row.preInstructions,
  postInstructions: row.postInstructions,
  protocol: row.protocolUpdatedAt && {
    steps: storedSteps(row.protocolSteps),
    updatedAt: row.protocolUpdatedAt,
    updatedByName: row.protocolUpdatedBy?.name ?? null,
  },
});
