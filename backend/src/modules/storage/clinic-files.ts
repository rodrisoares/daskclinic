import type { Prisma, StoredFile, StoredFileKind } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { acceptImage, EXTENSION_OF } from '../../common/images/image';
import type { ImageUpload } from '../../common/images/image-upload';
import { quotaBytes } from './quota';

export interface NewFile {
  id: string;
  kind: StoredFileKind;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
}

/** Confere a imagem enviada e prepara o arquivo dela, ainda sem gravar. */
export function newClinicImage(
  clinicId: string,
  kind: StoredFileKind,
  upload: ImageUpload | null,
  maxBytes: number,
): { file: NewFile; bytes: Buffer } {
  const { bytes, mimeType } = acceptImage(upload, maxBytes);
  const id = randomUUID();
  const storageKey = `clinics/${clinicId}/${id}.${EXTENSION_OF[mimeType]}`;
  const sizeBytes = bytes.length;
  return { file: { id, kind, storageKey, mimeType, sizeBytes }, bytes };
}

/**
 * Troca um arquivo da clínica por outro, ou por nenhum, com a cota em dia. O
 * `point` grava qual vale agora. Só com a clínica já presa pelo `lockClinic()`.
 * Devolve o que saiu; `false` se não havia nada para tirar.
 */
export async function swapClinicFile(
  tx: Prisma.TransactionClient,
  {
    clinicId,
    previousId,
    file,
    uploadedById,
  }: {
    clinicId: string;
    previousId: string | null;
    file: NewFile | null;
    uploadedById: string;
  },
  point: (fileId: string | null) => Promise<unknown>,
): Promise<StoredFile | null | false> {
  const previous = previousId
    ? await tx.storedFile.findUnique({ where: { id: previousId } })
    : null;
  if (!previous && !file) return false;
  const { storageUsedBytes } = await tx.clinic.findUniqueOrThrow({
    where: { id: clinicId },
    select: { storageUsedBytes: true },
  });
  const used =
    Number(storageUsedBytes) -
    (previous?.sizeBytes ?? 0) +
    (file?.sizeBytes ?? 0);
  if (file) {
    await assertFits(tx, clinicId, used);
    await tx.storedFile.create({
      data: { ...file, clinicId, uploadedById },
      select: { id: true },
    });
  }
  await point(file?.id ?? null);
  await tx.clinic.updateMany({
    where: { id: clinicId },
    data: { storageUsedBytes: used },
  });
  if (previous) {
    await tx.storedFile.deleteMany({ where: { id: previous.id } });
  }
  return previous;
}

/** Com a cota cheia, só o envio de arquivos para. O resto segue. */
async function assertFits(
  tx: Prisma.TransactionClient,
  clinicId: string,
  used: number,
): Promise<void> {
  const { seats } = await tx.subscription.findUniqueOrThrow({
    where: { clinicId },
    select: { seats: true },
  });
  if (used <= quotaBytes(seats)) return;
  throw new DomainException({
    code: ErrorCode.STORAGE_FULL,
    message: 'O espaço da clínica para arquivos está cheio.',
  });
}
