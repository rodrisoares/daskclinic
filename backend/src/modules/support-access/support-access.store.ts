import { Injectable } from '@nestjs/common';
import type { ClinicRole, Prisma, SupportEndReason } from '@prisma/client';
import {
  runAsSystem,
  runAsUser,
  runAsUserInClinic,
  type SupportActor,
} from '../../common/context/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuditAction } from '../audit/audit-actions';
import { AuditService } from '../audit/audit.service';
import type { ClientInfo } from '../auth/auth-types';
import {
  BELL_LINK,
  type NewNotification,
} from '../notifications/notification-types';
import { NotificationsService } from '../notifications/notifications.service';
import {
  endedText,
  endOf,
  endOfAccess,
  minutesBetween,
  startedText,
  SUPPORT_ACCESS_MS,
  type ViewedPerson,
} from './support-access-rules';

type Tx = Prisma.TransactionClient;

/** Um acesso com quem entrou e quem foi visto. */
export const ACCESS = {
  include: {
    platformUser: {
      select: {
        id: true,
        name: true,
        email: true,
        platformRole: true,
        isActive: true,
      },
    },
    clinic: { select: { id: true, name: true } },
    views: {
      orderBy: { startedAt: 'asc' },
      include: { user: { select: { id: true, name: true } } },
    },
  },
} as const satisfies Prisma.SupportAccessDefaultArgs;

export type AccessRow = Prisma.SupportAccessGetPayload<typeof ACCESS>;
type ViewRow = AccessRow['views'][number];

/** Quem vai ser visto, com o papel de agora. */
export interface ViewedMember {
  id: string;
  userId: string;
  role: ClinicRole;
  isHolder: boolean;
  user: { name: string };
}

const NO_CLIENT = { ip: '', userAgent: '' };

const personOf = ({ user, role, isHolder }: ViewRow): ViewedPerson => ({
  ...{ name: user.name, role, isHolder },
});

/** Quem é visto agora, ou quem foi visto por último. */
export const lastView = ({ views }: AccessRow): ViewRow => {
  const last = views.at(-1);
  if (!last) throw new Error('Um acesso de suporte sem a pessoa vista.');
  return last;
};

const actorOfAccess = (
  { id, clinicId, platformUserId }: AccessRow,
  viewedAsUserId: string,
): SupportActor => ({
  ...{ accessId: id, clinicId, staffId: platformUserId, viewedAsUserId },
});

/**
 * Os acessos de suporte no banco: abrir, trocar a pessoa vista e terminar,
 * cada um com os avisos e a auditoria na mesma transação.
 */
@Injectable()
export class SupportAccessStore {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  find(id: string): Promise<AccessRow | null> {
    return runAsSystem(() =>
      this.prisma.supportAccess.findUnique({ where: { id }, ...ACCESS }),
    );
  }

  findOpen(platformUserId: string): Promise<AccessRow | null> {
    return runAsSystem(() =>
      this.prisma.supportAccess.findFirst({
        where: { platformUserId, endedAt: null },
        ...ACCESS,
      }),
    );
  }

  async start(
    staff: { id: string; name: string; sessionId: string },
    member: ViewedMember,
    { clinicId, reason }: { clinicId: string; reason: string },
    client: ClientInfo,
  ): Promise<void> {
    const now = new Date();
    await runAsUserInClinic(staff.id, clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        const { id } = await tx.supportAccess.create({
          data: {
            ...{ clinicId, reason, platformUserId: staff.id },
            startedAt: now,
            expiresAt: new Date(now.getTime() + SUPPORT_ACCESS_MS),
          },
          select: { id: true },
        });
        await openView(tx, { id, clinicId }, member, now);
        await tx.session.updateMany({
          where: { id: staff.sessionId, revokedAt: null },
          data: { supportAccessId: id },
        });
        await this.tellStart(
          tx,
          clinicId,
          { staffName: staff.name, reason },
          member,
        );
        await this.audit.record(
          tx,
          { clinicIds: [clinicId], platform: true },
          {
            action: 'support.started',
            actorId: staff.id,
            entity: { type: 'User', id: member.userId },
            client,
            onPlatform: { reason },
            support: {
              ...{ accessId: id, clinicId, staffId: staff.id },
              viewedAsUserId: member.userId,
            },
          },
        );
      }),
    );
  }

  /** O tempo segue contando, e o acesso volta para só leitura. */
  async switchTo(
    access: AccessRow,
    member: ViewedMember,
    client: ClientInfo,
  ): Promise<boolean> {
    const now = new Date();
    const { clinicId, reason, platformUser } = access;
    const from = lastView(access);
    const about = { staffName: platformUser.name, reason };
    return this.change(access, async (tx) => {
      if (!(await closeView(tx, from.id, now))) return false;
      await openView(tx, access, member, now);
      await tx.supportAccess.updateMany({
        where: { id: access.id },
        data: { writeUnlockedUntil: null },
      });
      await this.tellStart(tx, clinicId, about, member);
      await this.tellEnd(tx, clinicId, [from.userId], () =>
        endedText(about, [personOf(from)], {
          minutes: minutesBetween(from.startedAt, now),
          wasUnlocked: from.wasUnlocked,
        }),
      );
      await this.record(tx, access, 'support.switched', client, {
        viewedAs: member.userId,
        details: { fromUserId: from.userId },
      });
      return true;
    });
  }

  /**
   * Termina o acesso, uma vez só: quem chega depois não avisa de novo. `client`
   * é de quem encerrou; sem ele, foi o sistema.
   */
  async finish(
    access: AccessRow,
    because: SupportEndReason,
    client?: ClientInfo,
  ): Promise<boolean> {
    const { id, clinicId, expiresAt, startedAt, reason, views } = access;
    const endedAt = endOf(expiresAt, new Date());
    const last = lastView(access);
    const about = { staffName: access.platformUser.name, reason };
    return this.change(access, async (tx) => {
      const { count } = await tx.supportAccess.updateMany({
        where: {
          ...{ id, endedAt: null },
          // Uma renovação no mesmo instante vale mais do que o prazo.
          ...(because === 'EXPIRED' && { expiresAt }),
        },
        data: { endedAt, endedReason: because, writeUnlockedUntil: null },
      });
      if (count === 0) return false;
      await closeView(tx, last.id, endedAt);
      const wasUnlocked = views.some((view) => view.wasUnlocked);
      const owners = await ownerIds(tx, clinicId);
      await this.tellEnd(tx, clinicId, owners, () =>
        endedText(about, views.map(personOf), {
          minutes: minutesBetween(startedAt, endedAt),
          wasUnlocked,
        }),
      );
      if (!owners.includes(last.userId)) {
        await this.tellEnd(tx, clinicId, [last.userId], () =>
          endedText(about, [personOf(last)], {
            minutes: minutesBetween(last.startedAt, endedAt),
            wasUnlocked: last.wasUnlocked,
          }),
        );
      }
      await this.record(tx, access, 'support.ended', client, {
        details: { because, wasUnlocked },
      });
      return true;
    });
  }

  /** Uma mudança no acesso, com a auditoria. `false`: ele já tinha mudado. */
  async update(
    access: AccessRow,
    where: Prisma.SupportAccessWhereInput,
    data: Prisma.SupportAccessUpdateManyMutationInput,
    action: AuditAction,
    client: ClientInfo,
  ): Promise<boolean> {
    return this.change(access, async (tx) => {
      const { count } = await tx.supportAccess.updateMany({
        where: { id: access.id, endedAt: null, ...where },
        data,
      });
      if (count === 0) return false;
      if (action === 'support.unlocked') {
        await tx.supportAccessView.updateMany({
          where: { id: lastView(access).id },
          data: { wasUnlocked: true },
        });
      }
      await this.record(tx, access, action, client);
      return true;
    });
  }

  /** A tela já sabe do fim: a sessão volta a ser só de quem está logado. */
  async leave(staffId: string, sessionId: string): Promise<void> {
    await runAsUser(staffId, () =>
      this.prisma.session.updateMany({
        where: { id: sessionId },
        data: { supportAccessId: null },
      }),
    );
  }

  /** Termina os que ficaram abertos sem ninguém. Devolve quantos. */
  async sweep(now: Date): Promise<number> {
    const open = await runAsSystem(() =>
      this.prisma.supportAccess.findMany({
        where: { endedAt: null },
        include: {
          ...ACCESS.include,
          sessions: {
            where: { revokedAt: null, expiresAt: { gt: now } },
            select: { id: true },
          },
        },
      }),
    );
    let ended = 0;
    for (const access of open) {
      const { isActive, platformRole } = access.platformUser;
      const because = endOfAccess(
        {
          expiresAt: access.expiresAt,
          staffIsActive: isActive && platformRole !== null,
          memberIsActive:
            (await this.member(access.clinicId, {
              userId: lastView(access).userId,
            })) !== null,
          hasSession: access.sessions.length > 0,
        },
        now,
      );
      if (because && (await this.finish(access, because))) ended += 1;
    }
    return ended;
  }

  /** Alguém que pode ser visto: ativo na clínica, e de fora da plataforma. */
  member(
    clinicId: string,
    who: { id: string } | { userId: string },
  ): Promise<ViewedMember | null> {
    return runAsSystem(() =>
      this.prisma.clinicMember.findFirst({
        where: {
          ...{ clinicId, ...who },
          isActive: true,
          user: { isActive: true, platformRole: null },
        },
        select: {
          ...{ id: true, userId: true, role: true, isHolder: true },
          user: { select: { name: true } },
        },
      }),
    );
  }

  private change<T>(
    { platformUserId, clinicId }: AccessRow,
    apply: (tx: Tx) => Promise<T>,
  ): Promise<T> {
    return runAsUserInClinic(platformUserId, clinicId, () =>
      this.prisma.$transaction(apply),
    );
  }

  private record(
    tx: Tx,
    access: AccessRow,
    action: AuditAction,
    client: ClientInfo | undefined,
    {
      viewedAs = lastView(access).userId,
      details,
    }: { viewedAs?: string; details?: Prisma.InputJsonObject } = {},
  ): Promise<void> {
    return this.audit.record(
      tx,
      { clinicIds: [access.clinicId], platform: true },
      {
        ...{ action, details },
        actorId: client ? access.platformUserId : null,
        entity: { type: 'User', id: viewedAs },
        client: client ?? NO_CLIENT,
        onPlatform: { reason: access.reason },
        support: actorOfAccess(access, viewedAs),
      },
    );
  }

  /** Os donos e quem vai ser visto, uma vez cada um. */
  private async tellStart(
    tx: Tx,
    clinicId: string,
    about: { staffName: string; reason: string },
    { userId, role, isHolder, user }: ViewedMember,
  ): Promise<void> {
    const people = new Set([...(await ownerIds(tx, clinicId)), userId]);
    const text = startedText(about, { name: user.name, role, isHolder });
    for (const id of people) {
      await this.notifications.sendWithin(tx, id, [
        notice(clinicId, 'support.started', text),
      ]);
    }
  }

  private async tellEnd(
    tx: Tx,
    clinicId: string,
    userIds: readonly string[],
    text: () => { title: string; body: string },
  ): Promise<void> {
    for (const id of userIds) {
      await this.notifications.sendWithin(tx, id, [
        notice(clinicId, 'support.ended', text()),
      ]);
    }
  }
}

const notice = (
  clinicId: string,
  kind: string,
  text: { title: string; body: string },
): NewNotification => ({
  ...{ clinicId, kind, category: 'support', title: text.title },
  // A lista de quem foi visto não tem limite; a coluna tem.
  body: text.body.slice(0, 1000),
  ...{ link: BELL_LINK, screen: 'Central de avisos' },
  isFixed: true,
});

const ownerIds = async (tx: Tx, clinicId: string): Promise<string[]> => {
  const owners = await tx.clinicMember.findMany({
    where: { clinicId, role: 'OWNER', isActive: true },
    select: { userId: true },
  });
  return owners.map(({ userId }) => userId);
};

const openView = (
  tx: Tx,
  { id, clinicId }: { id: string; clinicId: string },
  { userId, role, isHolder }: ViewedMember,
  startedAt: Date,
) =>
  tx.supportAccessView.create({
    data: {
      ...{ clinicId, supportAccessId: id, userId, role, isHolder, startedAt },
    },
    select: { id: true },
  });

const closeView = async (
  tx: Tx,
  id: string,
  endedAt: Date,
): Promise<boolean> => {
  const { count } = await tx.supportAccessView.updateMany({
    where: { id, endedAt: null },
    data: { endedAt },
  });
  return count > 0;
};
