import { Injectable } from '@nestjs/common';
import { runAsClinic } from '../../common/context/request-context';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { ImageFile } from '../../common/images/image';
import type { ImageUpload } from '../../common/images/image-upload';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import {
  newClinicImage,
  type NewFile,
  swapClinicFile,
} from '../storage/clinic-files';
import { FileStorage } from '../storage/file-storage';
import { activeMembership } from '../team/team-access';
import { authorOf, saveInClinic } from './clinic-saving';

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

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
    const clinicId = activeMembership(auth).clinic.id;
    const { file, bytes } = newClinicImage(
      ...([clinicId, 'LOGO', upload, LOGO_MAX_BYTES] as const),
    );
    await this.storage.replace(file.storageKey, bytes, () =>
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
    return saveInClinic(this.prisma, auth, client, async ({ tx, clinicId }) => {
      const { logoFileId: previousId } = await tx.clinic.findUniqueOrThrow({
        where: { id: clinicId },
        select: { logoFileId: true },
      });
      const previous = await swapClinicFile(
        tx,
        { clinicId, previousId, file, uploadedById: authorOf(auth) },
        (logoFileId) =>
          tx.clinic.updateMany({
            where: { id: clinicId },
            data: { logoFileId },
          }),
      );
      if (previous === false) return null;
      await this.audit.record(
        tx,
        { clinicIds: [clinicId], platform: false },
        {
          action: file ? 'clinic.logo_changed' : 'clinic.logo_removed',
          ...{ actorId: auth.user.id, client },
          entity: { type: 'Clinic', id: clinicId },
          changes: {
            logo: { from: previous?.id ?? null, to: file?.id ?? null },
          },
        },
      );
      return previous?.storageKey ?? null;
    });
  }
}
