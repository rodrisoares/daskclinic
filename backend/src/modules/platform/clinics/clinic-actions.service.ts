import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { DomainException } from '../../../common/errors/domain.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import { inBackground } from '../../../common/utils/in-background';
import {
  endOfDay,
  fullDate,
  startOfDay,
} from '../../../common/utils/zoned-time';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AuditAction } from '../../audit/audit-actions';
import { AuditService } from '../../audit/audit.service';
import type { AuthSession, ClientInfo } from '../../auth/auth-types';
import { ConfirmationService } from '../../auth/confirmation.service';
import { SecurityNotifier } from '../../auth/security-notifier';
import { OwnerNotifier } from '../../subscription/owner-notifier';
import { SITUATION_SELECT, situationOf } from '../../subscription/situation';
import { countUsedSeats, lockSeats, monthlyCents } from '../../team/seats';
import {
  clinicBlockedEmail,
  clinicUnblockedEmail,
  seatsChangedText,
  trialExtendedText,
} from './clinic-texts';
import type {
  BlockClinicDto,
  ChangeClinicSeatsDto,
  ExtendTrialDto,
} from './clinics.dto';
import { canExtendTrial, clinicNotFound } from './clinics-view.service';

/** "Até uma data" vai no máximo até aqui, contando de hoje. */
export const MAX_EXTENSION_DAYS = 90;

interface Change {
  action: AuditAction;
  /** O que a clínica também vê. */
  details?: Prisma.InputJsonObject;
  /** Só a plataforma vê. */
  reason?: string;
}

/** O que o super admin faz numa clínica. */
@Injectable()
export class ClinicActionsService {
  private readonly logger = new Logger(ClinicActionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly confirmation: ConfirmationService,
    private readonly notifier: SecurityNotifier,
    private readonly owners: OwnerNotifier,
  ) {}

  /** Ninguém da equipe entra. A assinatura fica como está. */
  async block(
    auth: AuthSession,
    clinicId: string,
    { kind, reason, password }: BlockClinicDto,
    client: ClientInfo,
  ): Promise<void> {
    const clinic = await this.find(clinicId);
    await this.confirmation.confirmPassword(auth, password, client);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.clinic.updateMany({
        where: { id: clinicId, blockedAt: null },
        data: {
          blockedAt: new Date(),
          blockedKind: kind,
          blockedReason: reason,
          blockedById: auth.user.id,
        },
      });
      if (count === 0) throw conflict('Esta clínica já está bloqueada.');
      await this.record(tx, auth, clinicId, client, {
        action: 'clinic.blocked',
        details: { kind },
        reason,
      });
    });
    const email = holderEmail(clinic);
    if (email) {
      this.notifier.send(
        clinicBlockedEmail(email, clinic.name, { kind, reason }),
      );
    }
  }

  /** Volta à situação de antes. */
  async unblock(
    auth: AuthSession,
    clinicId: string,
    note: string | undefined,
    client: ClientInfo,
  ): Promise<void> {
    const clinic = await this.find(clinicId);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.clinic.updateMany({
        where: { id: clinicId, blockedAt: { not: null } },
        data: {
          blockedAt: null,
          blockedKind: null,
          blockedReason: null,
          blockedById: null,
        },
      });
      if (count === 0) throw conflict('Esta clínica não está bloqueada.');
      await this.record(tx, auth, clinicId, client, {
        action: 'clinic.unblocked',
        reason: note || undefined,
      });
    });
    const email = holderEmail(clinic);
    if (email) this.notifier.send(clinicUnblockedEmail(email, clinic.name));
  }

  /** Mais dias de teste. Também reabre o de quem já caiu em somente leitura. */
  async extendTrial(
    auth: AuthSession,
    clinicId: string,
    { days, until, reason }: ExtendTrialDto,
    client: ClientInfo,
  ): Promise<void> {
    const clinic = await this.find(clinicId);
    const now = new Date();
    const { subscription, timezone } = clinic;
    const situation = situationOf(clinic, now);
    const { trialEndsAt, pastDueSince, status } = subscription;
    if (
      !trialEndsAt ||
      !canExtendTrial({
        ...{ situation, trialEndsAt },
        readOnlyBecause: pastDueSince ? 'PAST_DUE' : 'TRIAL',
      })
    ) {
      throw conflict(
        'O teste só pode ser estendido numa clínica em teste, ou que caiu em somente leitura quando ele acabou.',
      );
    }
    const newEnd = until
      ? chosenEnd(until, timezone, now, trialEndsAt)
      : endOfDay(trialEndsAt > now ? trialEndsAt : now, timezone, days);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.subscription.updateMany({
        // Outra prorrogação ou um pagamento no meio vale mais.
        where: { clinicId, status, trialEndsAt },
        data: { status: 'TRIAL', trialEndsAt: newEnd, readOnlySince: null },
      });
      if (count === 0) throw changed();
      await this.record(tx, auth, clinicId, client, {
        action: 'clinic.trial_extended',
        details: { from: trialEndsAt.toISOString(), to: newEnd.toISOString() },
        reason,
      });
    });
    this.tellHolder(
      clinicId,
      'trial_extended',
      trialExtendedText(clinic, newEnd),
    );
  }

  async changeSeats(
    auth: AuthSession,
    clinicId: string,
    { seats, currentSeats, reason }: ChangeClinicSeatsDto,
    client: ClientInfo,
  ): Promise<void> {
    const clinic = await this.find(clinicId);
    const { status, cycle, priceTable } = clinic.subscription;
    if (status === 'CANCELED') {
      throw conflict('As vagas de uma clínica cancelada não mudam.');
    }
    const changedNow = await this.prisma.$transaction(async (tx) => {
      const from = await lockSeats(tx, clinicId);
      // Repetir o mesmo pedido (dois cliques) não muda nada.
      if (from === seats) return false;
      if (from !== currentSeats) {
        throw conflict(
          'A quantidade de vagas mudou. Confira o valor e tente de novo.',
        );
      }
      const used = await countUsedSeats(tx, clinicId);
      if (seats < used) {
        throw conflict(
          `${used} vagas estão em uso. A clínica precisa desativar alguém ou cancelar um convite antes.`,
        );
      }
      await tx.subscription.updateMany({
        where: { clinicId },
        data: { seats },
      });
      await tx.seatChange.create({
        data: {
          ...{ clinicId, fromSeats: from, toSeats: seats },
          ...{ source: 'PLATFORM', changedById: auth.user.id, reason },
        },
        select: { id: true },
      });
      await this.record(tx, auth, clinicId, client, {
        action: 'clinic.seats_changed',
        details: { from, to: seats },
        reason,
      });
      return true;
    });
    if (!changedNow) return;
    this.tellHolder(
      clinicId,
      'seats_changed',
      seatsChangedText(
        clinic.name,
        { from: currentSeats, to: seats },
        {
          from: monthlyCents(priceTable, cycle, currentSeats),
          to: monthlyCents(priceTable, cycle, seats),
        },
      ),
    );
  }

  private async find(clinicId: string) {
    const clinic = await this.prisma.clinic.findUnique({
      where: { id: clinicId },
      select: {
        name: true,
        ...SITUATION_SELECT,
        subscription: { include: { priceTable: true } },
        members: {
          where: { isHolder: true },
          select: { user: { select: { email: true } } },
        },
      },
    });
    if (!clinic?.subscription) throw clinicNotFound();
    return { ...clinic, subscription: clinic.subscription };
  }

  /** Nas duas auditorias. O motivo fica só na da plataforma. */
  private record(
    tx: Prisma.TransactionClient,
    auth: AuthSession,
    clinicId: string,
    client: ClientInfo,
    { action, details, reason }: Change,
  ): Promise<void> {
    return this.audit.record(
      tx,
      { clinicIds: [clinicId], platform: true },
      {
        action,
        actorId: auth.user.id,
        entity: { type: 'Clinic', id: clinicId },
        details: { ...details, byPlatform: true },
        client,
        onPlatform: { reason },
      },
    );
  }

  private tellHolder(
    clinicId: string,
    kind: string,
    text: Parameters<OwnerNotifier['tell']>[2],
  ): void {
    inBackground(this.logger, `aviso ${kind}`, () =>
      this.owners.tell(clinicId, kind, text, 'holder'),
    );
  }
}

const holderEmail = ({
  members,
}: {
  members: { user: { email: string } }[];
}): string | undefined => members.at(0)?.user.email;

/** O fim do dia escolhido: depois do fim atual e em até 90 dias. */
function chosenEnd(
  day: string,
  timeZone: string,
  now: Date,
  trialEndsAt: Date,
): Date {
  const start = startOfDay(day, timeZone);
  const end = start && endOfDay(start, timeZone);
  const latest = endOfDay(now, timeZone, MAX_EXTENSION_DAYS);
  const today = endOfDay(now, timeZone);
  if (end && end > today && end > trialEndsAt && end <= latest) return end;
  throw new DomainException({
    code: ErrorCode.VALIDATION_ERROR,
    message: `Escolha uma data depois do fim atual do teste e até ${fullDate(latest, timeZone)}.`,
  });
}

const conflict = (message: string) =>
  new DomainException({ code: ErrorCode.CONFLICT, message });
const changed = () =>
  conflict('A clínica mudou enquanto você editava. Confira e tente de novo.');
