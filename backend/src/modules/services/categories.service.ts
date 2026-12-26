import { Injectable } from '@nestjs/common';
import { runAsClinic } from '../../common/context/request-context';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { fieldError } from '../../common/errors/field-error';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { lockClinic } from '../clinic-settings/lock-clinic';
import { activeMembership } from '../team/team-access';
import { nameKeys } from './name-keys';
import type { RenameCategoriesDto } from './services.dto';

/** As 5 categorias da clínica, que só mudam de nome. */
@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async rename(
    auth: AuthSession,
    { categories }: RenameCategoriesDto,
    client: ClientInfo,
  ): Promise<void> {
    const clinicId = activeMembership(auth).clinic.id;
    // Se uma categoria vier duas vezes, vale o último nome.
    const wanted = new Map(categories.map(({ id, name }) => [id, name]));
    await runAsClinic(clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        await lockClinic(tx, clinicId);
        const current = await tx.serviceCategory.findMany({
          where: { clinicId },
          orderBy: { sortOrder: 'asc' },
          select: { id: true, name: true },
        });
        const known = current.filter(({ id }) => wanted.has(id));
        if (known.length < wanted.size) {
          throw fieldError('categories', 'Esta categoria não está na lista.');
        }
        const next = current.map(({ id, name }) => ({
          ...{ id, from: name, to: wanted.get(id) ?? name },
        }));
        const renamed = next.filter(({ from, to }) => from !== to);
        if (renamed.length === 0) return;
        const keys = await nameKeys(
          tx,
          next.map(({ to }) => to),
        );
        // O aviso fica em cada nome mudado que repete o de outra categoria.
        assertDistinct(
          next
            .filter(
              ({ from, to }, i) =>
                from !== to &&
                keys.some((key, other) => other !== i && key === keys[i]),
            )
            .map(({ id }) => id),
        );
        // O banco só confere os nomes no fim: dois podem trocar entre si.
        for (const { id, to } of renamed) {
          await tx.serviceCategory.updateMany({
            where: { id, clinicId },
            data: { name: to },
          });
        }
        await this.audit.record(
          tx,
          { clinicIds: [clinicId], platform: false },
          {
            action: 'service.categories_renamed',
            actorId: auth.user.id,
            entity: { type: 'Clinic', id: clinicId },
            changes: {
              categories: renamed.map(({ from, to }) => ({ from, to })),
            },
            client,
          },
        );
      }),
    );
  }
}

function assertDistinct(repeated: string[]): void {
  if (repeated.length === 0) return;
  const message = 'Já existe uma categoria com esse nome.';
  throw new DomainException({
    ...{ code: ErrorCode.NAME_TAKEN, message },
    details: {
      fields: Object.fromEntries(repeated.map((id) => [id, [message]])),
      validation: repeated.map((id) => `${id}: ${message}`),
    },
  });
}
