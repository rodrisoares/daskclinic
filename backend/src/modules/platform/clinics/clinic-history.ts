import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { runAsClinic } from '../../../common/context/request-context';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AuditAction } from '../../audit/audit-actions';

/** Quantos registros a aba mostra. */
export const HISTORY_SIZE = 100;

/** O que a plataforma registra sobre uma clínica. */
const ON_PLATFORM = [
  'clinic.trial_started',
  'clinic.blocked',
  'clinic.unblocked',
  'clinic.trial_extended',
  'clinic.seats_changed',
  'clinic.price_changed',
  'clinic.holder_invite_resent',
  'clinic.holder_invite_updated',
  'team.invite_declined',
  'team.invite_requested',
  'team.email_change_requested',
  'account.email_changed',
  'account.email_change_refused',
  'team.two_factor_disabled',
] as const satisfies readonly AuditAction[];

/** O que só a auditoria da clínica tem. */
const IN_CLINIC = [
  'clinic.seats_changed',
  'clinic.read_only',
  'ownership.accepted',
] as const satisfies readonly AuditAction[];

export interface HistoryItem {
  id: string;
  at: Date;
  action: AuditAction;
  /** `null` quando foi o sistema. */
  actorName: string | null;
  byPlatform: boolean;
  /** A pessoa de quem o registro fala. */
  subjectName: string | null;
  reason: string | null;
  details: Record<string, unknown>;
}

interface Source {
  id: string;
  name: string;
  createdAt: Date;
  createdById: string | null;
}

/** O histórico de uma clínica, sem os valores para quem não os vê. */
@Injectable()
export class ClinicHistory {
  constructor(private readonly prisma: PrismaService) {}

  async of(clinic: Source, withValues: boolean): Promise<HistoryItem[]> {
    const clinicId = clinic.id;
    const page = {
      orderBy: { createdAt: 'desc' },
      take: HISTORY_SIZE,
    } as const;
    const [platform, own] = await Promise.all([
      this.prisma.platformAuditLog.findMany({
        where: { clinicId, action: { in: [...ON_PLATFORM] } },
        ...page,
      }),
      runAsClinic(clinicId, () =>
        this.prisma.auditLog.findMany({
          where: { clinicId, action: { in: [...IN_CLINIC] } },
          ...page,
        }),
      ),
    ]);
    const entries = [
      ...platform.map((row) => ({
        ...row,
        entityType: row.targetType,
        entityId: row.targetId,
      })),
      // O que a plataforma fez já veio da auditoria dela, com o motivo.
      ...own
        .filter(({ details }) => asObject(details).byPlatform !== true)
        .map((row) => ({ ...row, reason: null })),
    ];
    const names = await this.namesOf(entries, clinic.createdById);
    const items = entries.map((row): HistoryItem => {
      const { byPlatform = false, ...details } = asObject(row.details);
      if (!withValues) {
        delete details.fromCents;
        delete details.toCents;
      }
      return {
        id: row.id,
        at: row.createdAt,
        action: row.action as AuditAction,
        actorName: names.get(row.actorUserId ?? '') ?? null,
        byPlatform: byPlatform === true,
        subjectName:
          row.entityType === 'Clinic'
            ? null
            : (names.get(row.entityId ?? '') ?? null),
        reason: row.reason,
        details,
      };
    });
    const byPlatform = clinic.createdById !== null;
    items.push({
      id: `created-${clinicId}`,
      at: clinic.createdAt,
      action: 'clinic.created',
      actorName: names.get(clinic.createdById ?? '') ?? null,
      byPlatform,
      subjectName: null,
      reason: null,
      details: { byPlatform },
    });
    return items
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, HISTORY_SIZE);
  }

  /** O nome de cada id: contas e convites não repetem o UUID. */
  private async namesOf(
    entries: readonly { actorUserId: string | null; entityId: string | null }[],
    creatorId: string | null,
  ): Promise<Map<string, string>> {
    const ids = [
      ...new Set(
        [
          creatorId,
          ...entries.flatMap((row) => [row.actorUserId, row.entityId]),
        ].filter((id) => id !== null),
      ),
    ];
    const where = { id: { in: ids } };
    const select = { id: true, name: true } as const;
    const [people, invites] = await Promise.all([
      this.prisma.user.findMany({ where, select }),
      this.prisma.clinicInvite.findMany({ where, select }),
    ]);
    return new Map([...people, ...invites].map(({ id, name }) => [id, name]));
  }
}

const asObject = (
  details: Prisma.JsonValue | undefined,
): Record<string, unknown> => ({ ...(details as Record<string, unknown>) });
