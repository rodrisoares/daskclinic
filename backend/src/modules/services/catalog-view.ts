import type { Prisma } from '@prisma/client';
import type { AgendaPerson, Performer, ServicePerson } from './performers';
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
  /** Quem tem agenda agora e o realiza, por nome. */
  performers: Performer[];
}

export interface ServicesView {
  /** Sempre as 5, na ordem fixa. */
  categories: { id: string; name: string }[];
  /** Ativos e inativos, por nome. */
  services: ServiceListItem[];
  /** Quem tem agenda agora, por nome. */
  professionals: AgendaPerson[];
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
  /** Todos com agenda agora, por nome, também quem não o realiza. */
  professionals: ServicePerson[];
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

export const listItem = (
  row: Row,
  performers: Performer[],
): ServiceListItem => ({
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
  performers,
});

export const wholeService = (
  row: WholeRow,
  professionals: ServicePerson[],
): ServiceView => ({
  ...listItem(
    row,
    professionals
      .filter(({ performs }) => performs)
      .map(({ id, priceCents, durationMinutes }) => ({
        ...{ professionalId: id, priceCents, durationMinutes },
      })),
  ),
  professionals,
  preInstructions: row.preInstructions,
  postInstructions: row.postInstructions,
  protocol: row.protocolUpdatedAt && {
    steps: storedSteps(row.protocolSteps),
    updatedAt: row.protocolUpdatedAt,
    updatedByName: row.protocolUpdatedBy?.name ?? null,
  },
});
