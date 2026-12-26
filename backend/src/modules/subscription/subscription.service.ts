import { Injectable } from '@nestjs/common';
import type { BillingCycle, ClinicRole, Prisma } from '@prisma/client';
import { runAsClinic } from '../../common/context/request-context';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuditAction } from '../audit/audit-actions';
import { AuditService } from '../audit/audit.service';
import { assertNotReadOnly } from '../auth/access.guard';
import {
  type AuthSession,
  type ClientInfo,
  hidesValues,
} from '../auth/auth-types';
import { syncAgendaProfile } from '../professionals/agenda-profile';
import { lockSeats, monthlyCents, takesSeat } from '../team/seats';
import { activeMembership } from '../team/team-access';
import { graceEnd, type Situation, situationOf } from './situation';
import type { ChangeSeatsDto, SeatHolderDto } from './subscription.dto';

/** Quem ocupa uma vaga. */
export interface SeatHolderView extends SeatHolderDto {
  name: string;
  role: ClinicRole;
  isMe: boolean;
  /** Só num convite. */
  expiresAt: Date | null;
}

export interface SubscriptionView {
  situation: Situation;
  holderName: string | null;
  /** O último instante do teste. */
  trialEndsAt: Date | null;
  pastDueSince: Date | null;
  /** O último instante da tolerância. */
  graceEndsAt: Date | null;
  readOnlySince: Date | null;
  readOnlyBecause: 'TRIAL' | 'PAST_DUE' | null;
  canceledAt: Date | null;
  purgeAt: Date | null;
  /** A pessoa dispensou o aviso deste teste. */
  isTrialNoticeDismissed: boolean;
  cycle: BillingCycle;
  /**
   * Por mês, no ciclo da clínica: com 1 vaga, e cada vaga a mais. `null` para
   * o atendente no acesso de suporte.
   */
  baseCents: number | null;
  seatCents: number | null;
  seats: number;
  seatHolders: SeatHolderView[];
}

/** O que a equipe vê e muda da assinatura da clínica aberta. */
@Injectable()
export class SubscriptionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async view(auth: AuthSession): Promise<SubscriptionView> {
    const { clinic, id: memberId } = activeMembership(auth);
    const clinicId = clinic.id;
    const { subscription, members, invites } = await runAsClinic(
      clinicId,
      async () => ({
        subscription: await this.prisma.subscription.findUniqueOrThrow({
          where: { clinicId },
          include: { priceTable: true },
        }),
        members: await this.prisma.clinicMember.findMany({
          where: { clinicId, isActive: true },
          orderBy: { joinedAt: 'asc' },
          select: {
            id: true,
            role: true,
            isHolder: true,
            alsoAttends: true,
            trialNoticeDismissedUntil: true,
            user: { select: { name: true } },
          },
        }),
        invites: await this.prisma.clinicInvite.findMany({
          where: { clinicId, status: 'PENDING', expiresAt: { gt: new Date() } },
          orderBy: { createdAt: 'asc' },
        }),
      }),
    );
    const { trialEndsAt, pastDueSince, cycle, priceTable } = subscription;
    const situation = situationOf({ timezone: clinic.timezone, subscription });
    const graceEndsAt = pastDueSince && graceEnd(pastDueSince, clinic.timezone);
    const isLocked = situation === 'READ_ONLY';
    const readOnlyBecause = pastDueSince ? 'PAST_DUE' : 'TRIAL';
    // A tarefa agendada ainda não gravou: a trava começou logo depois do prazo.
    const end = pastDueSince ? graceEndsAt : trialEndsAt;
    const lockedAt = end && new Date(end.getTime() + 1);
    const dismissedUntil = members.find(
      ({ id }) => id === memberId,
    )?.trialNoticeDismissedUntil;
    const baseCents = monthlyCents(priceTable, cycle, 1);
    return {
      situation,
      holderName: members.find(({ isHolder }) => isHolder)?.user.name ?? null,
      trialEndsAt,
      pastDueSince,
      graceEndsAt,
      readOnlySince: isLocked ? (subscription.readOnlySince ?? lockedAt) : null,
      readOnlyBecause: isLocked ? readOnlyBecause : null,
      canceledAt: subscription.cancelEffectiveAt,
      purgeAt: subscription.purgeAt,
      isTrialNoticeDismissed: Boolean(
        dismissedUntil && trialEndsAt && dismissedUntil >= trialEndsAt,
      ),
      cycle,
      baseCents: hidesValues(auth) ? null : baseCents,
      seatCents: hidesValues(auth)
        ? null
        : monthlyCents(priceTable, cycle, 2) - baseCents,
      seats: subscription.seats,
      seatHolders: [
        ...members.filter(takesSeat).map(({ id, role, user }) => ({
          kind: 'member' as const,
          ...{ id, role, name: user.name },
          isMe: id === memberId,
          expiresAt: null,
        })),
        ...invites.filter(takesSeat).map(({ id, role, name, expiresAt }) => ({
          kind: 'invite' as const,
          ...{ id, role, name, expiresAt },
          isMe: false,
        })),
      ],
    };
  }

  /**
   * Muda a quantidade de vagas. Ela não fica abaixo das que estão em uso: em
   * somente leitura, com a tela de Usuários travada, quem pede diz aqui quem
   * perde a agenda.
   */
  async changeSeats(
    auth: AuthSession,
    { seats, currentSeats, release }: ChangeSeatsDto,
    client: ClientInfo,
  ): Promise<SubscriptionView> {
    const { clinic } = activeMembership(auth);
    const clinicId = clinic.id;
    if (clinic.situation === 'CANCELED') assertNotReadOnly(auth);
    const isReadOnly = clinic.situation === 'READ_ONLY';
    await runAsClinic(clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        const from = await lockSeats(tx, clinicId);
        // Repetir o mesmo pedido (dois cliques) não muda nada.
        if (from === seats) return;
        if (from !== currentSeats) {
          throw conflict(
            'A quantidade de vagas mudou. Confira o valor e tente de novo.',
          );
        }
        if (isReadOnly && seats > from) {
          throw conflict('Em somente leitura, só dá para diminuir as vagas.');
        }
        const inUse = await seatsInUse(tx, clinicId);
        const excess = Math.max(0, inUse.length - seats);
        if (!isReadOnly && excess > 0) {
          throw conflict(
            `${inUse.length} vagas estão em uso. Libere ${excess} em Usuários e tente de novo.`,
          );
        }
        const leaving = inUse.filter(({ kind, id }) =>
          release.some((item) => item.kind === kind && item.id === id),
        );
        if (leaving.length !== excess || release.length !== excess) {
          throw conflict(
            'A equipe mudou. Confira quem perde a agenda e tente de novo.',
          );
        }
        for (const person of leaving) {
          await this.release(tx, auth, client, person);
        }
        await tx.subscription.updateMany({
          where: { clinicId },
          data: { seats },
        });
        await tx.seatChange.create({
          data: {
            ...{ clinicId, fromSeats: from, toSeats: seats },
            source: 'OWNER',
            changedById: auth.user.id,
          },
          select: { id: true },
        });
        await this.record(tx, auth, client, 'clinic.seats_changed', {
          entity: { type: 'Clinic', id: clinicId },
          details: { from, to: seats },
        });
      }),
    );
    return this.view(auth);
  }

  async setTrialNotice(
    auth: AuthSession,
    dismissed: boolean,
  ): Promise<SubscriptionView> {
    const { clinic, id } = activeMembership(auth);
    await runAsClinic(clinic.id, async () => {
      const { trialEndsAt } = await this.prisma.subscription.findUniqueOrThrow({
        where: { clinicId: clinic.id },
        select: { trialEndsAt: true },
      });
      await this.prisma.clinicMember.updateMany({
        where: { id, clinicId: clinic.id },
        data: { trialNoticeDismissedUntil: dismissed ? trialEndsAt : null },
      });
    });
    return this.view(auth);
  }

  /** O dono deixa de atender, o profissional sai e o convite é cancelado. */
  private async release(
    tx: Prisma.TransactionClient,
    auth: AuthSession,
    client: ClientInfo,
    { kind, id, role }: SeatInUse,
  ): Promise<void> {
    const where = { id, clinicId: activeMembership(auth).clinic.id };
    const now = new Date();
    if (kind === 'invite') {
      await tx.clinicInvite.updateMany({
        where: { ...where, status: 'PENDING' },
        data: { status: 'CANCELED', canceledAt: now },
      });
      await this.record(tx, auth, client, 'team.invite_canceled', {
        entity: { type: 'ClinicInvite', id },
        details: { role },
      });
      return;
    }
    const isOwner = role === 'OWNER';
    await tx.clinicMember.updateMany({
      where,
      data: isOwner
        ? { alsoAttends: false }
        : {
            isActive: false,
            deactivatedAt: now,
            deactivatedById: auth.user.id,
          },
    });
    await syncAgendaProfile(tx, where.clinicId, { id });
    await this.record(
      tx,
      auth,
      client,
      isOwner ? 'team.attendance_changed' : 'team.member_deactivated',
      {
        entity: { type: 'ClinicMember', id },
        ...(isOwner && { details: { alsoAttends: false } }),
      },
    );
  }

  private record(
    tx: Prisma.TransactionClient,
    auth: AuthSession,
    client: ClientInfo,
    action: AuditAction,
    what: {
      entity: { type: string; id: string };
      details?: Prisma.InputJsonObject;
    },
  ): Promise<void> {
    return this.audit.record(
      tx,
      { clinicIds: [activeMembership(auth).clinic.id], platform: false },
      { ...what, action, actorId: auth.user.id, client },
    );
  }
}

interface SeatInUse extends SeatHolderDto {
  role: ClinicRole;
}

/** Só com a assinatura já presa pelo `lockSeats()`. */
async function seatsInUse(
  tx: Prisma.TransactionClient,
  clinicId: string,
): Promise<SeatInUse[]> {
  const select = { id: true, role: true, alsoAttends: true } as const;
  const members = await tx.clinicMember.findMany({
    where: { clinicId, isActive: true },
    select,
  });
  const invites = await tx.clinicInvite.findMany({
    where: { clinicId, status: 'PENDING', expiresAt: { gt: new Date() } },
    select,
  });
  return [
    ...members.map((row) => ({ kind: 'member' as const, ...row })),
    ...invites.map((row) => ({ kind: 'invite' as const, ...row })),
  ].filter(takesSeat);
}

const conflict = (message: string) =>
  new DomainException({ code: ErrorCode.CONFLICT, message });
