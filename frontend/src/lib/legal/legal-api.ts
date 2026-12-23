import { api } from '@/lib/api/client';

export type LegalKind =
  'TERMS_OF_USE' | 'PRIVACY_POLICY' | 'DATA_PROCESSING_AGREEMENT';

export interface LegalVersion {
  version: number;
  effectiveAt: string;
}

/** Um documento que falta aceitar. */
export interface PendingDocument extends LegalVersion {
  versionId: string;
  kind: LegalKind;
  changeSummary: string;
  changeItems: { title: string; text: string }[];
  /** A versão que ela substitui. */
  replaces: LegalVersion | null;
  /** As que a pessoa já aceitou. Vazia no primeiro aceite. */
  accepted: LegalVersion[];
}

export interface PublicDocument extends LegalVersion {
  kind: LegalKind;
  /** Seções com "## Título" e parágrafos separados por uma linha vazia. */
  body: string;
  /** Texto de exemplo, até a revisão jurídica. */
  isProvisional: boolean;
}

const SLUGS: Record<LegalKind, string> = {
  TERMS_OF_USE: 'terms-of-use',
  PRIVACY_POLICY: 'privacy-policy',
  DATA_PROCESSING_AGREEMENT: 'data-processing-agreement',
};

export const legalApi = {
  document: (kind: LegalKind) =>
    api.get<PublicDocument>(`/legal/documents/${SLUGS[kind]}`),
  pending: () => api.get<PendingDocument[]>('/legal/pending'),
  accept: (versionId: string) => api.post('/legal/acceptances', { versionId }),
};
