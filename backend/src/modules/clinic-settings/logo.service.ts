import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { runAsClinic } from '../../common/context/request-context';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import {
  acceptImage,
  EXTENSION_OF,
  type ImageFile,
} from '../../common/images/image';
import type { ImageUpload } from '../../common/images/image-upload';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuditAction } from '../audit/audit-actions';
import { AuditService } from '../audit/audit.service';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { FileStorage } from '../storage/file-storage';
import { quotaBytes } from '../storage/quota';
import { activeMembership } from '../team/team-access';
import { lockClinic } from './lock-clinic';

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

interface NewFile {
  id: string;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
}

/** O logo da clínica. Trocar ou tirar vale na hora. */
@Injectable()
export class LogoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: FileStorage,
  ) {}

  async set(
    auth: AuthSession,
    upload: ImageUpload | null,
    client: ClientInfo,
  ): Promise<void> {
    const { bytes, mimeType } = acceptImage(upload, LOGO_MAX_BYTES);
    const id = randomUUID();
    const clinicId = activeMembership(auth).clinic.id;
    const storageKey = `clinics/${clinicId}/${id}.${EXTENSION_OF[mimeType]}`;
    const file = { id, storageKey, mimeType, sizeBytes: bytes.length };
    await this.storage.replace(storageKey, bytes, () =>
      this.change(auth, file, client),
    );
  }

  async remove(auth: AuthSession, client: ClientInfo): Promise<void> {
    const previous = await this.change(auth, null, client);
    if (previous) await this.storage.remove(previous);
  }

  async read(
    auth: AuthSession,
  ): Promise<{ image: ImageFile; version: string }> {
    const clinicId = activeMembership(auth).clinic.id;
    const file = await runAsClinic(clinicId, async () => {
      const { logoFileId } = await this.prisma.clinic.findUniqueOrThrow({
        where: { id: clinicId },
        select: { logoFileId: true },
      });
      return (
        logoFileId &&
        (await this.prisma.storedFile.findUnique({ where: { id: logoFileId } }))
      );
    });
    const bytes = file && (await this.storage.read(file.storageKey));
    if (!file || !bytes) {
      throw new DomainException({
        code: ErrorCode.NOT_FOUND,
        message: 'A clínica está sem logo.',
      });
    }
    return { image: { bytes, mimeType: file.mimeType }, version: file.id };
  }

  /** Devolve o arquivo que ficou sem uso. Tirar o que não há não faz nada. */
  private change(
    auth: AuthSession,
    file: NewFile | null,
    client: ClientInfo,
  ): Promise<string | null> {
    const clinicId = activeMembership(auth).clinic.id;
    return runAsClinic(clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        await lockClinic(tx, clinicId);
        const { logoFileId, storageUsedBytes } =
          await tx.clinic.findUniqueOrThrow({
            where: { id: clinicId },
            select: { logoFileId: true, storageUsedBytes: true },
          });
        const previous = logoFileId
          ? await tx.storedFile.findUnique({ where: { id: logoFileId } })
          : null;
        if (!previous && !file) return null;
        const used =
          Number(storageUsedBytes) -
          (previous?.sizeBytes ?? 0) +
          (file?.sizeBytes ?? 0);
        if (file) {
          await assertFits(tx, clinicId, used);
          await tx.storedFile.create({
            data: {
              ...{ ...file, clinicId, kind: 'LOGO' },
              uploadedById: auth.support?.staff.id ?? auth.user.id,
            },
            select: { id: true },
          });
        }
        await tx.clinic.updateMany({
          where: { id: clinicId },
          data: { logoFileId: file?.id ?? null, storageUsedBytes: used },
        });
        if (previous) {
          await tx.storedFile.deleteMany({ where: { id: previous.id } });
        }
        const action: AuditAction = file
          ? 'clinic.logo_changed'
          : 'clinic.logo_removed';
        await this.audit.record(
          tx,
          { clinicIds: [clinicId], platform: false },
          {
            ...{ action, actorId: auth.user.id, client },
            entity: { type: 'Clinic', id: clinicId },
            changes: {
              logo: { from: previous?.id ?? null, to: file?.id ?? null },
            },
          },
        );
        return previous?.storageKey ?? null;
      }),
    );
  }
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
