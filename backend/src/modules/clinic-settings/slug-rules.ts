import type { Prisma } from '@prisma/client';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { RESERVED_SLUGS } from '../auth/signup/clinic-slug';

const DAY_MS = 24 * 60 * 60_000;
/** O nome antigo fica guardado para a própria clínica por este tempo. */
export const SLUG_RESERVED_MS = 90 * DAY_MS;
/** Quantas trocas cabem em 90 dias, contando a volta a um nome antigo. */
export const MAX_SLUG_CHANGES = 3;
const SLUG_WINDOW_MS = 90 * DAY_MS;

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const SLUG_MIN = 3;
export const SLUG_MAX = 40;
export const SLUG_MESSAGE =
  'Use de 3 a 40 letras minúsculas, números e hifens, sem hífen no começo nem no fim.';
export const isNewSlug = (slug: string): boolean =>
  slug.length >= SLUG_MIN && slug.length <= SLUG_MAX && SLUG_PATTERN.test(slug);

/**
 * Se outra clínica usa o nome, ou o tem reservado. Só o sistema vê as outras
 * clínicas. As em uso vêm antes: quem acabou de largar um nome já o deixou
 * reservado.
 */
export async function isSlugTaken(
  tx: Prisma.TransactionClient,
  slug: string,
  clinicId: string,
): Promise<boolean> {
  if (RESERVED_SLUGS.has(slug)) return true;
  const user = await tx.clinic.findFirst({
    where: { slug, id: { not: clinicId } },
    select: { id: true },
  });
  if (user) return true;
  const reservation = await tx.clinicSlugChange.findFirst({
    where: {
      ...{ fromSlug: slug, clinicId: { not: clinicId } },
      reservedUntil: { gt: new Date() },
    },
    select: { id: true },
  });
  return reservation !== null;
}

export interface SlugChanges {
  /** Quantas trocas ainda cabem. */
  left: number;
  /** Quando cabe outra, se não houver nenhuma. */
  nextAt: Date | null;
}

export async function slugChanges(
  tx: Prisma.TransactionClient,
  clinicId: string,
): Promise<SlugChanges> {
  const recent = await tx.clinicSlugChange.findMany({
    where: {
      clinicId,
      createdAt: { gt: new Date(Date.now() - SLUG_WINDOW_MS) },
    },
    orderBy: { createdAt: 'desc' },
    take: MAX_SLUG_CHANGES,
    select: { createdAt: true },
  });
  const left = MAX_SLUG_CHANGES - recent.length;
  const oldest = recent.at(-1);
  return {
    left,
    nextAt:
      left === 0 && oldest
        ? new Date(oldest.createdAt.getTime() + SLUG_WINDOW_MS)
        : null,
  };
}

export const slugTaken = () =>
  new DomainException({
    code: ErrorCode.SLUG_TAKEN,
    message: 'Esse nome já é de outra clínica. Tente outro.',
  });

export const slugChangeLimit = (nextAt: Date | null) =>
  new DomainException({
    code: ErrorCode.SLUG_CHANGE_LIMIT,
    message: 'O nome no link já mudou 3 vezes em 90 dias.',
    details: { nextAt: nextAt?.toISOString() ?? null },
  });
