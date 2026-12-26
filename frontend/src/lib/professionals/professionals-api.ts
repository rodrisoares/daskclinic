import { api } from '@/lib/api/client';
import { apiUrl } from '@/lib/api/api-url';
import type { WeekDay } from '@/lib/clinic-settings/clinic-settings-api';
import type {
  ProtocolStep,
  ServiceCategory,
} from '@/lib/services/services-api';

/** A foto do perfil profissional. A versão muda a cada troca. */
export interface ProfessionalPhoto {
  version: string;
}

/** Alguém com agenda na clínica. */
export interface Professional {
  id: string;
  memberId: string;
  userId: string;
  /** O nome da conta. */
  name: string;
  /** Como as pacientes veem. */
  displayName: string;
  specialty: string | null;
  council: string | null;
  /** Uma das cores dos serviços. */
  color: string;
  photo: ProfessionalPhoto | null;
  role: 'OWNER' | 'PROFESSIONAL';
  isHolder: boolean;
  isMe: boolean;
  joinedAt: string;
  showOnline: boolean;
  /** A grade: sempre os 7 dias. */
  week: WeekDay[];
  /** Os que realiza, também os inativos. */
  serviceIds: string[];
  /** Faz um injetável sem ter o registro no conselho. */
  missingCouncil: boolean;
}

/** O preço e a duração próprios. Vazios, valem os do serviço. */
export interface OwnTerms {
  priceCents: number | null;
  durationMinutes: number | null;
}

export interface ProfessionalsView {
  /** Só quem tem agenda agora. */
  professionals: Professional[];
  categories: ServiceCategory[];
  services: {
    id: string;
    name: string;
    categoryId: string;
    isActive: boolean;
    own: ({ professionalId: string } & OwnTerms)[];
  }[];
  clinicWeek: WeekDay[];
}

/** O que a própria pessoa também muda. */
export interface ProfileChanges {
  displayName?: string;
  specialty?: string | null;
  council?: string | null;
  /** Só os dias que mudaram. */
  week?: WeekDay[];
}

export interface ProfessionalChanges extends ProfileChanges {
  color?: string;
  showOnline?: boolean;
  addServiceIds?: string[];
  removeServiceIds?: string[];
}

type SavedStep = Required<ProtocolStep>;

/** A versão própria do protocolo de um serviço. */
export interface OwnProtocol {
  steps: SavedStep[];
  updatedAt: string;
  updatedByName: string | null;
  updatedByMe: boolean;
  /** A clínica mudou o dela depois que esta versão foi escrita ou conferida. */
  isOutdated: boolean;
  /** O da clínica como era nessa última vez. */
  seenSteps: SavedStep[];
}

export interface ClinicProtocol {
  steps: SavedStep[];
  updatedAt: string;
  updatedByName: string | null;
}

/** Um procedimento que a pessoa realiza. */
export interface MyProtocol {
  serviceId: string;
  name: string;
  clinic: ClinicProtocol | null;
  own: OwnProtocol | null;
}

export interface MyProfessionalView {
  professional: Professional;
  clinicWeek: WeekDay[];
  holderName: string | null;
  serviceNames: string[];
  protocols: MyProtocol[];
}

const ROOT = '/professionals';
const one = (id: string) => `${ROOT}/${encodeURIComponent(id)}`;

/** As rotas dos profissionais da clínica aberta. Só para donos. */
export const professionalsApi = {
  list: (signal?: AbortSignal) => api.get<ProfessionalsView>(ROOT, { signal }),
  save: (id: string, changes: ProfessionalChanges) =>
    api.patch<ProfessionalsView>(one(id), changes),
  sendPhoto: (id: string, image: Blob) =>
    api.sendImage<ProfessionalsView>(`${one(id)}/photo`, image),
  removePhoto: (id: string) =>
    api.delete<ProfessionalsView>(`${one(id)}/photo`),
};

const MINE = '/my-professional';
const mine = (serviceId: string) =>
  `${MINE}/protocols/${encodeURIComponent(serviceId)}`;

/** O perfil, a grade e os protocolos de quem está no sistema. */
export const myProfessionalApi = {
  view: (signal?: AbortSignal) => api.get<MyProfessionalView>(MINE, { signal }),
  save: (changes: ProfileChanges) =>
    api.patch<MyProfessionalView>(MINE, changes),
  sendPhoto: (image: Blob) =>
    api.sendImage<MyProfessionalView>(`${MINE}/photo`, image),
  removePhoto: () => api.delete<MyProfessionalView>(`${MINE}/photo`),
  /**
   * Cria ou edita a versão própria. O `seenAt` é a data do protocolo da clínica
   * que a tela mostrava: mudar depois dela deixa a versão por conferir.
   */
  saveProtocol: (serviceId: string, steps: ProtocolStep[], seenAt: string) =>
    api.put<MyProfessionalView>(mine(serviceId), { steps, seenAt }),
  checkProtocol: (serviceId: string, seenAt: string) =>
    api.post<MyProfessionalView>(`${mine(serviceId)}/check`, { seenAt }),
  /** Volta a usar o da clínica. */
  removeProtocol: (serviceId: string) =>
    api.delete<MyProfessionalView>(mine(serviceId)),
};

export const professionalPhotoUrl = (
  id: string,
  photo: ProfessionalPhoto | null,
): string | null =>
  photo && apiUrl(`${one(id)}/photo?v=${encodeURIComponent(photo.version)}`);
