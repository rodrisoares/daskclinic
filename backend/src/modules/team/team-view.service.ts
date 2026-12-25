import { Injectable } from '@nestjs/common';
import type { ClinicRole, SubscriptionStatus } from '@prisma/client';
import { runAsClinic, runAsSystem } from '../../common/context/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { OPEN_BY_CODE } from '../auth/account/email-change.service';
import { type PersonPhoto, personPhoto } from '../auth/account/person-photo';
import { type AuthSession, hidesValues } from '../auth/auth-types';
import { countUsedSeats, monthlyCents, takesSeat } from './seats';
import { activeMembership } from './team-access';

export interface SeatsView {
  total: number;
  used: number;
  /**
   * O valor do plano hoje e com uma vaga a mais. `null` para o atendente no
   * acesso de suporte.
   */
  monthlyCents: number | null;
  nextMonthlyCents: number | null;
  isTrial: boolean;
}

export interface MemberView {
  id: string;
  name: string;
  email: string;
  photo: PersonPhoto | null;
  phone: string | null;
  role: ClinicRole;
  isHolder: boolean;
  alsoAttends: boolean;
  takesSeat: boolean;
  isActive: boolean;
  isMe: boolean;
  lastAccess: { at: Date; browser: string | null; os: string | null } | null;
  deactivated: { at: Date; byName: string | null } | null;
  twoFactorEnabled: boolean;
  /** Dono de outra clínica: o 2FA, só o suporte desliga. */
  canResetTwoFactor: boolean;
  /** Ainda não trocou a senha temporária, vencida ou não. */
  tempPassword: { expiresAt: Date | null } | null;
  /** O e-mail novo que esta clínica pediu e que a pessoa ainda não confirmou. */
  pendingEmail: string | null;
  /** Tem um pedido de titularidade aberto, que cai se sair ou mudar de papel. */
  hasOwnershipRequest: boolean;
}

/** Um papel que precisa do 2FA para entrar na clínica. */
export interface TwoFactorRequirementView {
  role: ClinicRole;
  since: Date;
  byName: string;
}

export interface InviteView {
  id: string;
  name: string;
  email: string;
  role: ClinicRole;
  alsoAttends: boolean;
  takesSeat: boolean;
  sentAt: Date;
  expiresAt: Date;
  isExpired: boolean;
  newInviteRequestedAt: Date | null;
}

export interface TeamView {
  seats: SeatsView;
  holderName: string | null;
  members: MemberView[];
  invites: InviteView[];
  twoFactorRequirements: TwoFactorRequirementView[];
}

/** A tela de Usuários: a equipe, os convites e as vagas. */
@Injectable()
export class TeamViewService {
  constructor(private readonly prisma: PrismaService) {}

  async view(auth: AuthSession): Promise<TeamView> {
    const clinicId = activeMembership(auth).clinic.id;
    const now = new Date();
    const [members, requirements, plan] = await Promise.all([
      this.members(clinicId, auth.user.id),
      this.requirements(clinicId),
      runAsClinic(clinicId, async () => ({
        subscription: await this.prisma.subscription.findUniqueOrThrow({
          where: { clinicId },
          select: {
            seats: true,
            status: true,
            cycle: true,
            priceTable: true,
          },
        }),
        used: await this.prisma.$transaction((tx) =>
          countUsedSeats(tx, clinicId),
        ),
        invites: await this.prisma.clinicInvite.findMany({
          where: { clinicId, status: 'PENDING' },
          orderBy: { createdAt: 'asc' },
        }),
      })),
    ]);
    const { subscription, used, invites } = plan;
    const { seats, status, cycle, priceTable } = subscription;
    return {
      seats: {
        total: seats,
        used,
        monthlyCents: hidesValues(auth)
          ? null
          : monthlyCents(priceTable, cycle, seats),
        nextMonthlyCents: hidesValues(auth)
          ? null
          : monthlyCents(priceTable, cycle, seats + 1),
        isTrial: status === ('TRIAL' satisfies SubscriptionStatus),
      },
      holderName: members.find(({ isHolder }) => isHolder)?.name ?? null,
      members,
      invites: invites.map((invite) => ({
        id: invite.id,
        name: invite.name,
        email: invite.email,
        role: invite.role,
        alsoAttends: invite.alsoAttends,
        takesSeat: takesSeat(invite) && invite.expiresAt > now,
        sentAt: invite.lastSentAt,
        expiresAt: invite.expiresAt,
        isExpired: invite.expiresAt <= now,
        newInviteRequestedAt: invite.newInviteRequestedAt,
      })),
      twoFactorRequirements: requirements,
    };
  }

  /** Quem ligou pode já ter saído: o nome, só o sistema lê sempre. */
  private async requirements(
    clinicId: string,
  ): Promise<TwoFactorRequirementView[]> {
    const rows = await runAsSystem(() =>
      this.prisma.twoFactorRequirement.findMany({
        where: { clinicId },
        orderBy: { createdAt: 'asc' },
        select: {
          role: true,
          createdAt: true,
          requiredBy: { select: { name: true } },
        },
      }),
    );
    return rows.map(({ role, createdAt, requiredBy }) => ({
      ...{ role, since: createdAt, byName: requiredBy.name },
    }));
  }

  /**
   * O 2FA, os aparelhos e os outros vínculos são da conta: só o sistema os lê.
   * Daqui sai apenas o que a tela mostra.
   */
  private async members(clinicId: string, me: string): Promise<MemberView[]> {
    const { rows, sessions, changes } = await runAsSystem(async () => {
      const rows = await this.prisma.clinicMember.findMany({
        where: { clinicId },
        orderBy: { joinedAt: 'asc' },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              photoVersion: true,
              mustChangePassword: true,
              tempPasswordExpiresAt: true,
              twoFactor: { select: { enabledAt: true } },
              memberships: {
                where: { isActive: true },
                select: { role: true, clinicId: true },
              },
            },
          },
          deactivatedBy: { select: { name: true } },
        },
      });
      const userId = { in: rows.map((row) => row.userId) };
      const sessions = await this.prisma.session.findMany({
        where: { userId, activeClinicId: clinicId },
        orderBy: { lastActivityAt: 'desc' },
        distinct: ['userId'],
        select: { userId: true, browser: true, os: true },
      });
      // Quem tem uma clínica só entra direto, sem escolher.
      const direct = await this.prisma.session.findMany({
        where: { userId, activeClinicId: null },
        orderBy: { lastActivityAt: 'desc' },
        distinct: ['userId'],
        select: { userId: true, browser: true, os: true },
      });
      const changes = await this.prisma.emailChangeRequest.findMany({
        where: { userId, requestedClinicId: clinicId, ...OPEN_BY_CODE },
        select: { userId: true, newEmail: true },
      });
      return { rows, sessions: { chosen: sessions, direct }, changes };
    });
    const transfer = await runAsClinic(clinicId, () =>
      this.prisma.ownershipTransfer.findFirst({
        where: { clinicId, status: 'PENDING' },
        select: { toUserId: true },
      }),
    );
    return rows.map(({ user, ...row }) => {
      const mine = ({ userId }: { userId: string }) => userId === user.id;
      const others = user.memberships.filter(
        (item) => item.clinicId !== clinicId,
      );
      const device =
        sessions.chosen.find(mine) ??
        (others.length === 0 ? sessions.direct.find(mine) : undefined);
      const twoFactorEnabled = Boolean(user.twoFactor?.enabledAt);
      const isOwner =
        row.role === 'OWNER' || others.some(({ role }) => role === 'OWNER');
      return {
        id: row.id,
        name: user.name,
        email: user.email,
        photo: personPhoto(user),
        phone: user.phone,
        role: row.role,
        isHolder: row.isHolder,
        alsoAttends: row.alsoAttends,
        takesSeat: row.isActive && takesSeat(row),
        isActive: row.isActive,
        isMe: user.id === me,
        lastAccess: row.lastAccessAt && {
          at: row.lastAccessAt,
          browser: device?.browser ?? null,
          os: device?.os ?? null,
        },
        deactivated: row.deactivatedAt && {
          at: row.deactivatedAt,
          byName: row.deactivatedBy?.name ?? null,
        },
        twoFactorEnabled,
        canResetTwoFactor: row.isActive && twoFactorEnabled && !isOwner,
        tempPassword:
          row.isActive && user.mustChangePassword && others.length === 0
            ? { expiresAt: user.tempPasswordExpiresAt }
            : null,
        pendingEmail: changes.find(mine)?.newEmail ?? null,
        hasOwnershipRequest: transfer?.toUserId === user.id,
      };
    });
  }
}
