import { api } from '@/lib/api/client';
import type {
  OwnProtocol,
  OwnTerms,
  ProfessionalPhoto,
} from '@/lib/professionals/professionals-api';

export type ServiceKind = 'PROCEDURE' | 'CONSULTATION';
export type ConsultationKind = 'EVALUATION' | 'RETURN' | 'OTHER';

export interface ServiceCategory {
  id: string;
  name: string;
}

/** O que a pessoa preenche num serviço. */
export interface ServiceFields {
  name: string;
  categoryId: string;
  kind: ServiceKind;
  /** Só na consulta. */
  consultationKind: ConsultationKind | null;
  durationMinutes: number;
  priceCents: number;
  /** A faixa do agendamento, sempre uma das cores da tela. */
  color: string;
  /** 0: sem preparo. */
  prepMinutes: number;
  /** A espera: os dois juntos, ou nenhum. */
  waitStartMinutes: number | null;
  waitDurationMinutes: number | null;
  showOnline: boolean;
  showPriceOnline: boolean;
  returnAfterDays: number | null;
  suggestedSessions: number | null;
  preInstructions: string | null;
  postInstructions: string | null;
  isActive: boolean;
}

export interface ServiceListItem extends Omit<
  ServiceFields,
  'preInstructions' | 'postInstructions'
> {
  id: string;
  deactivatedAt: string | null;
  /** O que ainda depende do serviço. */
  usage: { futureAppointments: number; soldPackages: number };
  /** Quem realiza e tem agenda agora, por nome. */
  performers: ({ professionalId: string } & OwnTerms)[];
}

/** Uma pessoa com agenda, num serviço. */
export interface ServicePerformer extends ServiceProfessional, OwnTerms {
  performs: boolean;
  /** É a própria pessoa conectada. */
  isMe: boolean;
  /** A versão própria do protocolo, se tiver. */
  version: OwnProtocol | null;
}

/** Só quem mudou. */
export type PerformerChange = {
  id: string;
  performs: boolean;
} & Partial<OwnTerms>;

/** Alguém com agenda, no que as telas de serviço mostram. */
export interface ServiceProfessional {
  id: string;
  displayName: string;
  /** O nome da conta. */
  name: string;
  color: string;
  photo: ProfessionalPhoto | null;
}

export interface ServicesView {
  /** Quem tem agenda agora, por nome. */
  professionals: ServiceProfessional[];
  /** Na ordem da tela. */
  categories: ServiceCategory[];
  /** Ativos e inativos, por nome. */
  services: ServiceListItem[];
}

export interface ProtocolStep {
  /** O passo novo ainda não tem. */
  id?: string;
  text: string;
}

export interface Protocol {
  steps: Required<ProtocolStep>[];
  updatedAt: string;
  updatedByName: string | null;
}

export interface ServiceView extends ServiceListItem {
  preInstructions: string | null;
  postInstructions: string | null;
  /** Numa consulta, são os passos de quando ela era procedimento. */
  protocol: Protocol | null;
  /** Todos com agenda agora, por nome. */
  professionals: ServicePerformer[];
}

/** O que a tela manda ao salvar. */
export type ServiceChanges = Partial<ServiceFields> & {
  professionals?: PerformerChange[];
};

const ROOT = '/services';

/** As rotas dos serviços da clínica aberta. Só para donos. */
export const servicesApi = {
  list: (signal?: AbortSignal) => api.get<ServicesView>(ROOT, { signal }),
  one: (id: string, signal?: AbortSignal) =>
    api.get<ServiceView>(`${ROOT}/${encodeURIComponent(id)}`, { signal }),
  create: (
    fields: ServiceFields & {
      protocolSteps?: { text: string }[];
      professionals?: PerformerChange[];
    },
  ) => api.post<ServiceView>(ROOT, fields),
  save: (id: string, changes: ServiceChanges) =>
    api.patch<ServiceView>(`${ROOT}/${id}`, changes),
  /** A lista inteira, na ordem. Vazia, apaga o protocolo. */
  saveProtocol: (id: string, steps: ProtocolStep[]) =>
    api.put<ServiceView>(`${ROOT}/${id}/protocol`, { steps }),
  /** A versão própria de alguém, mudada por um dono. */
  saveVersion: (
    id: string,
    professionalId: string,
    steps: ProtocolStep[],
    seenAt: string,
  ) =>
    api.put<ServiceView>(`${ROOT}/${id}/versions/${professionalId}`, {
      steps,
      seenAt,
    }),
  /** Só as categorias com nome novo. */
  renameCategories: (categories: ServiceCategory[]) =>
    api.patch<ServicesView>('/service-categories', { categories }),
};
