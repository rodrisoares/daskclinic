import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { fieldError } from '../../common/errors/field-error';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuditAction } from '../audit/audit-actions';
import { AuditService } from '../audit/audit.service';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { type Saving, saveInClinic } from '../clinic-settings/clinic-saving';
import { nameKeys } from '../services/name-keys';
import { MAX_TAGS } from './patient-options';
import { clinicTags } from './patient-tags';
import type { Tag, TagRef } from './patient-view';

/** As etiquetas livres da clínica. */
@Injectable()
export class TagsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  create(
    auth: AuthSession,
    name: string,
    client: ClientInfo,
  ): Promise<{ tag: TagRef; tags: Tag[] }> {
    return saveInClinic(this.prisma, auth, client, async (saving) => {
      const { tx, clinicId } = saving;
      const others = await allTags(saving);
      await assertNameFree(saving, name, others);
      if (others.length >= MAX_TAGS) {
        throw fieldError(
          ...(['name', `A clínica já tem ${MAX_TAGS} etiquetas.`] as const),
          ErrorCode.CONFLICT,
        );
      }
      const tag = await tx.patientTag.create({
        data: { clinicId, name },
        select: { id: true, name: true },
      });
      await this.record(saving, 'patient_tag.created', tag, {});
      return {
        tag: { id: tag.id, name: tag.name },
        tags: await clinicTags(tx, clinicId),
      };
    });
  }

  rename(
    auth: AuthSession,
    id: string,
    name: string,
    client: ClientInfo,
  ): Promise<Tag[]> {
    return saveInClinic(this.prisma, auth, client, async (saving) => {
      const { tx, clinicId } = saving;
      const all = await allTags(saving);
      const current = findTag(all, id);
      if (current.name !== name) {
        const others = all.filter((tag) => tag.id !== id);
        await assertNameFree(saving, name, others);
        await tx.patientTag.updateMany({
          where: { id, clinicId },
          data: { name },
        });
        await this.record(
          ...([saving, 'patient_tag.renamed', { id, name }] as const),
          { changes: { name: { from: current.name, to: name } } },
        );
      }
      return clinicTags(tx, clinicId);
    });
  }

  /** Sai de todos os pacientes que a tinham. */
  remove(auth: AuthSession, id: string, client: ClientInfo): Promise<Tag[]> {
    return saveInClinic(this.prisma, auth, client, async (saving) => {
      const { tx, clinicId } = saving;
      const tag = findTag(await allTags(saving), id);
      const { count } = await tx.patientTagAssignment.deleteMany({
        where: { clinicId, tagId: id },
      });
      await tx.patientTag.deleteMany({ where: { id, clinicId } });
      await this.record(saving, 'patient_tag.deleted', tag, {
        details: { patients: count },
      });
      return clinicTags(tx, clinicId);
    });
  }

  private record(
    { tx, clinicId, auth, client }: Saving,
    action: AuditAction,
    { id, name }: TagRef,
    {
      changes,
      details,
    }: { changes?: Prisma.InputJsonObject; details?: Prisma.InputJsonObject },
  ): Promise<void> {
    return this.audit.record(
      tx,
      { clinicIds: [clinicId], platform: false },
      {
        ...{ action, actorId: auth.user.id, client, changes },
        entity: { type: 'PatientTag', id },
        details: { name, ...details },
      },
    );
  }
}

const allTags = ({ tx, clinicId }: Saving): Promise<TagRef[]> =>
  tx.patientTag.findMany({
    where: { clinicId },
    select: { id: true, name: true },
  });

function findTag(tags: TagRef[], id: string): TagRef {
  const tag = tags.find((item) => item.id === id);
  if (tag) return tag;
  throw new DomainException({
    code: ErrorCode.NOT_FOUND,
    message: 'Esta etiqueta não foi encontrada.',
  });
}

async function assertNameFree(
  { tx }: Saving,
  name: string,
  others: TagRef[],
): Promise<void> {
  const [wanted, ...keys] = await nameKeys(tx, [
    name,
    ...others.map((tag) => tag.name),
  ]);
  if (!keys.includes(wanted)) return;
  throw fieldError(
    'name',
    'Já existe uma etiqueta com esse nome.',
    ErrorCode.NAME_TAKEN,
  );
}
