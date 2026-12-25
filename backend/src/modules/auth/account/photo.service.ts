import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { runAsUser } from '../../../common/context/request-context';
import { DomainException } from '../../../common/errors/domain.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import {
  acceptImage,
  EXTENSION_OF,
  type ImageFile,
  type ImageMimeType,
} from '../../../common/images/image';
import type { ImageUpload } from '../../../common/images/image-upload';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AuditAction } from '../../audit/audit-actions';
import { AuditService } from '../../audit/audit.service';
import { FileStorage } from '../../storage/file-storage';
import {
  accountPerson,
  type AuthSession,
  type ClientInfo,
} from '../auth-types';

export const PHOTO_MAX_BYTES = 1024 * 1024;

interface PhotoRow {
  id: string;
  photoVersion: string | null;
  photoMimeType: string | null;
}

const PHOTO = { id: true, photoVersion: true, photoMimeType: true } as const;
const NO_PHOTO = {
  ...{ photoVersion: null, photoMimeType: null, photoSizeBytes: null },
};

const photoKey = (row: PhotoRow): string | null =>
  row.photoVersion &&
  `users/${row.id}/${row.photoVersion}.${EXTENSION_OF[row.photoMimeType as ImageMimeType]}`;

/** A foto da conta, a mesma em todas as clínicas da pessoa. */
@Injectable()
export class PhotoService {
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
    const { bytes, mimeType } = acceptImage(upload, PHOTO_MAX_BYTES);
    const photo = {
      ...{ photoVersion: randomUUID(), photoMimeType: mimeType },
      photoSizeBytes: bytes.length,
    };
    const key = photoKey({ id: auth.user.id, ...photo }) as string;
    await this.storage.replace(key, bytes, () =>
      this.change(auth, photo, 'account.photo_updated', client),
    );
  }

  async remove(auth: AuthSession, client: ClientInfo): Promise<void> {
    const previous = await this.change(
      auth,
      NO_PHOTO,
      'account.photo_removed',
      client,
    );
    if (previous) await this.storage.remove(previous);
  }

  /** Quem não enxerga a pessoa não a acha: o banco a esconde. */
  async read(
    userId: string,
  ): Promise<{ image: ImageFile; version: string | null }> {
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: PHOTO,
    });
    const key = row && photoKey(row);
    const bytes = key && (await this.storage.read(key));
    if (!row || !bytes) {
      throw new DomainException({
        code: ErrorCode.NOT_FOUND,
        message: 'Foto não encontrada.',
      });
    }
    return {
      image: { bytes, mimeType: row.photoMimeType as string },
      version: row.photoVersion,
    };
  }

  /** Devolve o arquivo que ficou sem uso. Tirar o que não há não faz nada. */
  private change(
    auth: AuthSession,
    data: Prisma.UserUpdateManyMutationInput,
    action: AuditAction,
    client: ClientInfo,
  ): Promise<string | null> {
    const { id } = auth.user;
    return runAsUser(id, () =>
      this.prisma.$transaction(async (tx) => {
        // Duas trocas juntas passam uma por vez, e nenhum arquivo se perde.
        await tx.$queryRaw`SELECT 1 AS locked FROM "User" WHERE id = ${id} FOR UPDATE`;
        const row = await tx.user.findUniqueOrThrow({
          where: { id },
          select: PHOTO,
        });
        const previous = photoKey(row);
        if (!previous && data.photoVersion === null) return null;
        await tx.user.updateMany({ where: { id }, data });
        await this.audit.recordAccount(tx, accountPerson(auth), {
          ...{ action, by: 'person', client },
        });
        return previous;
      }),
    );
  }
}
