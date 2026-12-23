import type { LegalDocumentKind } from '@prisma/client';

/** Os documentos que alguém da clínica aceita, na ordem em que são pedidos. */
export const ACCEPTED_KINDS = [
  'TERMS_OF_USE',
  'PRIVACY_POLICY',
  'DATA_PROCESSING_AGREEMENT',
] as const satisfies readonly LegalDocumentKind[];

export type AcceptedKind = (typeof ACCEPTED_KINDS)[number];

/** O endereço de cada texto na API, aberto a qualquer pessoa. */
export const PUBLIC_DOCUMENTS: ReadonlyMap<string, AcceptedKind> = new Map([
  ['terms-of-use', 'TERMS_OF_USE'],
  ['privacy-policy', 'PRIVACY_POLICY'],
  ['data-processing-agreement', 'DATA_PROCESSING_AGREEMENT'],
]);

/** Um item de "O que mudou". */
export interface ChangeItem {
  title: string;
  text: string;
}

/** Quem está abrindo o sistema, em qual clínica e desde quando. */
export interface LegalReader {
  userId: string;
  clinicId: string;
  /** Só quem é titular aceita o contrato, em nome da clínica. */
  isHolder: boolean;
  openedAt: Date;
}

export interface VersionRow {
  id: string;
  kind: LegalDocumentKind;
  version: number;
  effectiveAt: Date;
  acceptances: readonly { userId: string; clinicId: string }[];
}

export interface PendingVersion {
  current: VersionRow;
  /** A que ela substitui. */
  previous: VersionRow | null;
  /** As que já foram aceitas, da mais nova para a mais antiga. */
  accepted: VersionRow[];
}

/**
 * Os Termos e a Política valem para a conta: um aceite serve em todas as
 * clínicas da pessoa. O contrato é um aceite por clínica.
 */
export const isAccepted = (
  { kind, acceptances }: VersionRow,
  { userId, clinicId }: LegalReader,
): boolean =>
  acceptances.some((item) =>
    kind === 'DATA_PROCESSING_AGREEMENT'
      ? item.clinicId === clinicId
      : item.userId === userId,
  );

/**
 * O que falta aceitar. Só contam as versões que já valiam quando a página foi
 * aberta.
 */
export function pendingVersions(
  versions: readonly VersionRow[],
  reader: LegalReader,
): PendingVersion[] {
  return ACCEPTED_KINDS.flatMap((kind) => {
    if (kind === 'DATA_PROCESSING_AGREEMENT' && !reader.isHolder) return [];
    const all = versions
      .filter((item) => item.kind === kind)
      .sort((a, b) => b.version - a.version);
    const inForce = all.filter(
      ({ effectiveAt }) => effectiveAt <= reader.openedAt,
    );
    if (inForce.length === 0) return [];
    const [current, previous = null] = inForce;
    const accepted = all.filter((item) => isAccepted(item, reader));
    return accepted.some(({ version }) => version >= current.version)
      ? []
      : [{ current, previous, accepted }];
  });
}
