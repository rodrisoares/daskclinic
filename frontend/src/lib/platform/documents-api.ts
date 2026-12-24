import { api } from '@/lib/api/client';
import type { LegalKind } from '@/lib/legal/legal-api';
import type { ClinicRole, ClinicSituation } from '@/lib/session/session-api';

/** Os três da clínica e a política do link de agendamento. */
export type DocumentKind = LegalKind | 'LINK_PRIVACY_POLICY';

export interface DocumentVersion {
  id: string;
  version: number;
  effectiveAt: string;
  status: 'SCHEDULED' | 'IN_FORCE' | 'REPLACED';
  changeSummary: string;
  changeItems: { title: string; text: string }[];
  /** Texto de exemplo, até a revisão jurídica. */
  isProvisional: boolean;
  createdAt: string;
  createdByName: string | null;
  updatedAt: string | null;
  updatedByName: string | null;
  acceptedPeople: number;
  acceptedClinics: number;
}

/** Os aceites da versão em vigor. */
export interface DocumentTotals {
  people: number;
  acceptedPeople: number;
  clinics: number;
  completeClinics: number;
  partialClinics: number;
  emptyClinics: number;
}

export interface DocumentView {
  kind: DocumentKind;
  /** A mais nova primeiro. */
  versions: DocumentVersion[];
  /** Vazio no do link, que é aceito pelas pacientes. */
  totals: DocumentTotals | null;
}

export interface DocumentText extends DocumentVersion {
  kind: DocumentKind;
  body: string;
  /** O texto da versão de antes. */
  previousBody: string | null;
}

export interface AcceptancePerson {
  userId: string;
  name: string;
  role: ClinicRole;
  isHolder: boolean;
  acceptedAt: string | null;
  lastAccessAt: string | null;
}

export interface AcceptanceClinic {
  id: string;
  name: string;
  holderName: string | null;
  situation: ClinicSituation;
  accepted: number;
  total: number;
  people: AcceptancePerson[];
}

export interface VersionInput {
  changeSummary: string;
  changeItems: { title: string; text: string }[];
  body: string;
  isProvisional: boolean;
  /** "aaaa-mm-dd", no horário de Brasília. */
  effectiveOn: string;
}

export const DOCUMENTS_KEY = ['platform', 'documents'];
export const documentTextKey = (id: string) => [...DOCUMENTS_KEY, 'text', id];
export const acceptancesKey = (kind: DocumentKind) => [
  ...DOCUMENTS_KEY,
  'acceptances',
  kind,
];

const version = (id: string) =>
  `/platform/documents/versions/${encodeURIComponent(id)}`;

/** Os documentos e as versões deles. Só do super admin. */
export const documentsApi = {
  list: (signal?: AbortSignal) =>
    api.get<DocumentView[]>('/platform/documents', { signal }),
  text: (id: string, signal?: AbortSignal) =>
    api.get<DocumentText>(version(id), { signal }),
  acceptances: (kind: DocumentKind, signal?: AbortSignal) =>
    api.get<{ clinics: AcceptanceClinic[] }>(
      `/platform/documents/${kind}/acceptances`,
      { signal },
    ),
  publish: (kind: DocumentKind, input: VersionInput) =>
    api.post<DocumentView[]>(`/platform/documents/${kind}/versions`, input),
  update: (id: string, input: VersionInput) =>
    api.patch<DocumentView[]>(version(id), input),
};
