import { Injectable } from '@nestjs/common';
import { runAsClinic } from '../../common/context/request-context';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { ImageFile } from '../../common/images/image';
import type { ImageUpload } from '../../common/images/image-upload';
import { PrismaService } from '../../prisma/prisma.service';
import { PHOTO_MAX_BYTES } from '../auth/account/photo.service';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { authorOf, saveInClinic } from '../clinic-settings/clinic-saving';
import {
  newClinicImage,
  type NewFile,
  swapClinicFile,
} from '../storage/clinic-files';
import { FileStorage } from '../storage/file-storage';
import { activeMembership } from '../team/team-access';
import {
  findProfile,
  ProfessionalsService,
  type ProfileTarget,
} from './professionals.service';

/** A foto do perfil profissional, que conta no espaço da clínica. */
@Injectable()
export class ProfessionalPhotoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly professionals: ProfessionalsService,
    private readonly storage: FileStorage,
  ) {}

  async set(
    auth: AuthSession,
    target: ProfileTarget,
    upload: ImageUpload | null,
    client: ClientInfo,
  ): Promise<void> {
    const { file, bytes } = newClinicImage(
      activeMembership(auth).clinic.id,
      'PROFESSIONAL_PHOTO',
      ...([upload, PHOTO_MAX_BYTES] as const),
    );
    await this.storage.replace(file.storageKey, bytes, () =>
      this.change(auth, target, file, client),
    );
  }

  async remove(
    auth: AuthSession,
    target: ProfileTarget,
    client: ClientInfo,
  ): Promise<void> {
    const previous = await this.change(auth, target, null, client);
    if (previous) await this.storage.remove(previous);
  }

  async read(
    auth: AuthSession,
    id: string,
  ): Promise<{ image: ImageFile; version: string }> {
    const clinicId = activeMembership(auth).clinic.id;
    const file = await runAsClinic(clinicId, async () => {
      const profile = await this.prisma.professionalProfile.findFirst({
        where: { id, clinicId },
        select: { photoFileId: true },
      });
      return (
        profile?.photoFileId &&
        (await this.prisma.storedFile.findUnique({
          where: { id: profile.photoFileId },
        }))
      );
    });
    const bytes = file && (await this.storage.read(file.storageKey));
    if (!file || !bytes) {
      throw new DomainException({
        code: ErrorCode.NOT_FOUND,
        message: 'Foto não encontrada.',
      });
    }
    return { image: { bytes, mimeType: file.mimeType }, version: file.id };
  }

  /** Devolve o arquivo que ficou sem uso. Tirar o que não há não faz nada. */
  private change(
    auth: AuthSession,
    target: ProfileTarget,
    file: NewFile | null,
    client: ClientInfo,
  ): Promise<string | null> {
    return saveInClinic(this.prisma, auth, client, async (saving) => {
      const { tx, clinicId } = saving;
      const profile = await findProfile(saving, target);
      const previous = await swapClinicFile(
        tx,
        {
          ...{ clinicId, previousId: profile.photoFileId, file },
          uploadedById: authorOf(auth),
        },
        (photoFileId) =>
          tx.professionalProfile.updateMany({
            where: { id: profile.id, clinicId },
            data: { photoFileId },
          }),
      );
      if (previous === false) return null;
      await this.professionals.record(
        saving,
        file ? 'professional.photo_changed' : 'professional.photo_removed',
        profile,
        { photo: { from: previous?.id ?? null, to: file?.id ?? null } },
      );
      return previous?.storageKey ?? null;
    });
  }
}
