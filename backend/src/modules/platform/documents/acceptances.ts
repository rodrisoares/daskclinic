import type { LegalDocumentKind, Prisma } from '@prisma/client';
import { ACCEPTED_KINDS, type AcceptedKind } from '../../legal/legal-documents';

/** As versões, com os aceites de cada uma. */
export const VERSION_ACCEPTANCES = {
  select: {
    id: true,
    kind: true,
    version: true,
    effectiveAt: true,
    acceptances: {
      select: { userId: true, clinicId: true, acceptedAt: true },
    },
  },
} as const satisfies Prisma.LegalDocumentVersionDefaultArgs;

export type VersionAcceptances = Prisma.LegalDocumentVersionGetPayload<
  typeof VERSION_ACCEPTANCES
>;

/** A versão que vale agora, em cada documento. */
export function versionsInForce<
  T extends { kind: LegalDocumentKind; version: number; effectiveAt: Date },
>(versions: readonly T[], now: Date): Map<LegalDocumentKind, T> {
  const found = new Map<LegalDocumentKind, T>();
  for (const item of versions) {
    if (item.effectiveAt > now) continue;
    const other = found.get(item.kind);
    if (!other || other.version < item.version) found.set(item.kind, item);
  }
  return found;
}

/**
 * Quando a pessoa aceitou. Os Termos e a Política valem em todas as clínicas
 * dela; o contrato é um aceite da clínica, por quem era titular.
 */
export function acceptedAt(
  { kind, acceptances }: Pick<VersionAcceptances, 'kind' | 'acceptances'>,
  person: { userId: string; clinicId: string },
): Date | null {
  const mine = acceptances.filter((item) =>
    kind === 'DATA_PROCESSING_AGREEMENT'
      ? item.clinicId === person.clinicId
      : item.userId === person.userId,
  );
  if (mine.length === 0) return null;
  return new Date(Math.min(...mine.map((item) => item.acceptedAt.getTime())));
}

export const isAcceptedKind = (kind: LegalDocumentKind): kind is AcceptedKind =>
  (ACCEPTED_KINDS as readonly LegalDocumentKind[]).includes(kind);

/** Quem precisa aceitar: todo mundo, ou só quem é titular, no contrato. */
export const mustAccept = (
  kind: LegalDocumentKind,
  { isHolder }: { isHolder: boolean },
): boolean => kind !== 'DATA_PROCESSING_AGREEMENT' || isHolder;
