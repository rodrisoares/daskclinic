import { api } from '@/lib/api/client';
import type { PersonPhoto } from '@/lib/images/person-photo';

/** Um dono da clínica que pode receber a titularidade. */
export interface OwnershipCandidate {
  /** O id do vínculo com a clínica, e não o da conta. */
  id: string;
  name: string;
  photo: PersonPhoto | null;
  email: string;
  alsoAttends: boolean;
  twoFactorEnabled: boolean;
}

export interface OwnershipRequest {
  id: string;
  direction: 'sent' | 'received';
  /** Quem está do outro lado. */
  name: string;
  email: string;
  createdAt: string;
}

/** A tela da titularidade, do jeito de quem está vendo. */
export interface OwnershipView {
  holder: {
    name: string;
    photo: PersonPhoto | null;
    isMe: boolean;
    alsoAttends: boolean;
    /** `null`: desde a criação da clínica. */
    since: string | null;
  };
  /** Vazia para quem não é titular. */
  owners: OwnershipCandidate[];
  /** Só para os dois lados do pedido. */
  request: OwnershipRequest | null;
  /** Para quem passou a titularidade, até a próxima transferência. */
  passedTo: { name: string; at: string } | null;
  plan: {
    monthlyCents: number | null;
    cycle: 'MONTHLY' | 'SEMIANNUAL' | 'ANNUAL';
  };
}

export const ownershipKey = (clinicId: string | null | undefined) => [
  'ownership',
  clinicId ?? '',
];

const request = (id: string) => `/ownership/requests/${encodeURIComponent(id)}`;

/** As rotas da titularidade. Só para donos. */
export const ownershipApi = {
  view: (signal?: AbortSignal) =>
    api.get<OwnershipView>('/ownership', { signal }),
  request: (memberId: string, password: string) =>
    api.post<OwnershipView>('/ownership/requests', { memberId, password }),
  cancel: (id: string) => api.post<OwnershipView>(`${request(id)}/cancel`),
  accept: (id: string, password: string) =>
    api.post<OwnershipView>(`${request(id)}/accept`, { password }),
  decline: (id: string) => api.post<OwnershipView>(`${request(id)}/decline`),
};
