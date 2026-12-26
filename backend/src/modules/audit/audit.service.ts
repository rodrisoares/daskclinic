import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  currentRequestContext,
  type SupportActor,
} from '../../common/context/request-context';
import { rlsSettings } from '../../prisma/rls-client';
import { AUDIT_ACTIONS, type AuditAction } from './audit-actions';

/** Onde o registro aparece. */
export interface AuditPlaces {
  clinicIds: readonly string[];
  /** Também na auditoria da plataforma. */
  platform: boolean;
}

export interface AuditEntry {
  action: AuditAction;
  /** Quem fez, ou `null` quando foi o sistema. */
  actorId: string | null;
  /** Sobre o que é: a conta de alguém, um agendamento. */
  entity?: { type: string; id: string };
  /** O que ajuda a entender, sem dados pessoais. */
  details?: Prisma.InputJsonObject;
  /** O antes e o depois, só na auditoria da clínica e sem dados pessoais. */
  changes?: Prisma.InputJsonObject;
  /** O paciente do registro. Só na auditoria da clínica. */
  patientId?: string;
  /** Os dados pessoais dele, que a anonimização troca. Exige o `patientId`. */
  personalChanges?: Prisma.InputJsonObject;
  client: { ip: string; userAgent: string };
  /**
   * Só na auditoria da plataforma: a clínica não vê o motivo nem o antes e
   * depois. `aboutClinic` diz de qual clínica é, se a `entity` não for ela.
   */
  onPlatform?: {
    aboutClinic?: string;
    reason?: string;
    changes?: Prisma.InputJsonObject;
  };
  /** O acesso de suporte, se não for o do pedido em andamento. */
  support?: SupportActor;
}

/** A pessoa e os lugares em que ela atua. */
export interface AuditedPerson {
  id: string;
  platformRole: string | null;
  memberships: readonly { clinic: { id: string } }[];
}

/**
 * Quem fez, na auditoria de uma clínica. No acesso de suporte, é alguém da
 * plataforma, e não a pessoa vista. Em outra clínica da mesma conta, que não
 * tem nada com o acesso, fica só que foi a plataforma.
 */
function actorOf(
  { actorId, details }: AuditEntry,
  support: SupportActor | undefined,
  clinicId: string,
) {
  const actorKind = actorId ? ('USER' as const) : ('SYSTEM' as const);
  if (!support) return { actorKind, actorUserId: actorId, details };
  const actorUserId = actorId && support.staffId;
  if (support.clinicId !== clinicId) {
    return {
      ...{ actorKind, actorUserId },
      details: actorId ? { ...details, byPlatform: true } : details,
    };
  }
  return {
    actorKind: actorId ? ('SUPPORT' as const) : actorKind,
    actorUserId,
    details,
    supportAccessId: support.accessId,
    viewedAsUserId: support.viewedAsUserId,
  };
}

/**
 * Grava na auditoria, sempre dentro da transação da ação: ou as duas ficam, ou
 * nenhuma. O registro não muda depois.
 */
@Injectable()
export class AuditService {
  async record(
    tx: Prisma.TransactionClient,
    places: AuditPlaces,
    entry: AuditEntry,
  ): Promise<void> {
    const { action, actorId, entity, details } = entry;
    const support = entry.support ?? currentRequestContext()?.support;
    const common = {
      action,
      category: AUDIT_ACTIONS[action],
      ip: entry.client.ip.slice(0, 64),
      userAgent: entry.client.userAgent.slice(0, 400),
    };
    for (const clinicId of places.clinicIds) {
      await enterContext(tx, clinicId, '');
      await tx.auditLog.create({
        data: {
          ...common,
          ...actorOf(entry, support, clinicId),
          clinicId,
          changes: entry.changes,
          patientId: entry.patientId,
          personalChanges: entry.personalChanges,
          entityType: entity?.type,
          entityId: entity?.id,
        },
        select: { id: true },
      });
    }
    // O que o suporte faz na clínica fica também na auditoria da plataforma.
    const bySupport = support && places.clinicIds.includes(support.clinicId);
    if (places.platform || bySupport) {
      await enterContext(tx, '', 'SYSTEM');
      await tx.platformAuditLog.create({
        data: {
          ...common,
          actorUserId: actorId && (support?.staffId ?? actorId),
          details: support
            ? {
                ...details,
                supportAccessId: support.accessId,
                viewedAsUserId: support.viewedAsUserId,
              }
            : details,
          clinicId:
            entry.onPlatform?.aboutClinic ??
            support?.clinicId ??
            (entity?.type === 'Clinic' ? entity.id : undefined),
          reason: entry.onPlatform?.reason,
          changes: entry.onPlatform?.changes,
          targetType: entity?.type,
          targetId: entity?.id,
        },
        select: { id: true },
      });
    }
    // O resto da transação segue como quem a abriu.
    const { clinicId, platformRole } = rlsSettings(
      currentRequestContext() ?? { kind: 'request' },
    );
    await enterContext(tx, clinicId, platformRole);
  }

  /**
   * Algo que aconteceu com a conta. Ela é a mesma em todas as clínicas da
   * pessoa, então todas ficam sabendo.
   */
  recordAccount(
    tx: Prisma.TransactionClient,
    person: AuditedPerson,
    entry: Pick<AuditEntry, 'action' | 'details' | 'client'> & {
      by: 'person' | 'system';
    },
  ): Promise<void> {
    const { by, ...rest } = entry;
    return this.record(
      tx,
      {
        clinicIds: person.memberships.map(({ clinic }) => clinic.id),
        platform: person.platformRole !== null,
      },
      {
        ...rest,
        actorId: by === 'person' ? person.id : null,
        entity: { type: 'User', id: person.id },
      },
    );
  }
}

/**
 * O RLS só aceita o registro na clínica do contexto, e a pessoa pode ter
 * várias. A troca vale só dentro desta transação.
 */
const enterContext = (
  tx: Prisma.TransactionClient,
  clinicId: string,
  platformRole: string,
) => tx.$queryRaw`
  SELECT set_config('app.clinic_id', ${clinicId}, true) AS clinic_id,
         set_config('app.platform_role', ${platformRole}, true) AS platform_role`;
