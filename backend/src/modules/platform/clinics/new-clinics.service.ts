import { Injectable } from '@nestjs/common';
import type { ClinicInvite, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { DomainException } from '../../../common/errors/domain.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import { DEFAULT_TIME_ZONE } from '../../../common/utils/zoned-time';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AuditAction } from '../../audit/audit-actions';
import { AuditService } from '../../audit/audit.service';
import type { AuthSession, ClientInfo } from '../../auth/auth-types';
import { ConfirmationService } from '../../auth/confirmation.service';
import { SecurityNotifier } from '../../auth/security-notifier';
import { SignupService } from '../../auth/signup/signup.service';
import { createInitialSettings } from '../../clinic-settings/initial-settings';
import { PricesService } from '../../prices/prices.service';
import { newInviteLink } from '../../team/invites.service';
import { inviteInvalid } from '../../team/team-access';
import { holderInviteEmail, inviteUrl } from '../../team/team-texts';
import { isUniqueViolation } from '../../team/team.service';
import type { CreateClinicDto, UpdateHolderInviteDto } from './clinics.dto';
import { HolderInviteLimiter } from './holder-invite-limiter';

/** Duas clínicas com o mesmo nome podem escolher juntas o mesmo endereço. */
const SLUG_ATTEMPTS = 5;

/**
 * As clínicas criadas pelo super admin. O teste só começa quando a pessoa
 * convidada aceita e vira titular.
 */
@Injectable()
export class NewClinicsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly confirmation: ConfirmationService,
    private readonly notifier: SecurityNotifier,
    private readonly signup: SignupService,
    private readonly prices: PricesService,
    private readonly limiter: HolderInviteLimiter,
  ) {}

  async create(
    auth: AuthSession,
    { name, type, holderName, holderEmail, seats, cycle }: CreateClinicDto,
    client: ClientInfo,
  ): Promise<{ clinicId: string; inviteLink: string }> {
    const hasAccount = await this.assertCanHold(holderEmail);
    this.limiter.check(holderEmail);
    const prices = await this.prices.current();
    const clinicId = randomUUID();
    const { token, data } = newInviteLink(clinicId);
    const save = async (tx: Prisma.TransactionClient, slug: string) => {
      await tx.clinic.create({
        data: {
          ...{ id: clinicId, name, slug, type },
          timezone: DEFAULT_TIME_ZONE,
          createdById: auth.user.id,
        },
        select: { id: true },
      });
      await tx.subscription.create({
        data: {
          ...{ clinicId, seats, cycle, status: 'TRIAL' },
          priceTableId: prices.id,
        },
        select: { id: true },
      });
      await tx.clinicInvite.create({
        data: {
          ...{ clinicId, name: holderName, email: holderEmail, ...data },
          ...{ role: 'OWNER', becomesHolder: true },
          invitedById: auth.user.id,
        },
        select: { id: true },
      });
      await createInitialSettings(tx, clinicId);
      await this.audit.record(
        tx,
        { clinicIds: [clinicId], platform: true },
        {
          action: 'clinic.created',
          actorId: auth.user.id,
          entity: { type: 'Clinic', id: clinicId },
          details: { seats, cycle, byPlatform: true },
          client,
        },
      );
    };
    for (let attempt = 1; ; attempt += 1) {
      const slug = await this.signup.pickSlug(name);
      try {
        await this.prisma.$transaction((tx) => save(tx, slug));
        break;
      } catch (err: unknown) {
        if (!isUniqueViolation(err) || attempt === SLUG_ATTEMPTS) throw err;
      }
    }
    this.limiter.count(holderEmail);
    this.notifier.send(
      holderInviteEmail({
        ...{ to: holderEmail, name: holderName, hasAccount, token },
        clinic: { name, timezone: DEFAULT_TIME_ZONE },
        expiresAt: data.expiresAt,
      }),
    );
    return { clinicId, inviteLink: inviteUrl(token) };
  }

  /** Outro link, por mais 7 dias, também para o vencido e o recusado. */
  async resend(
    auth: AuthSession,
    clinicId: string,
    client: ClientInfo,
  ): Promise<string> {
    const invite = await this.find(clinicId);
    return this.renew(auth, invite, {}, 'clinic.holder_invite_resent', client);
  }

  /** Um e-mail corrigido recebe um convite novo. Só o nome não manda nada. */
  async update(
    auth: AuthSession,
    clinicId: string,
    { name, email, password }: UpdateHolderInviteDto,
    client: ClientInfo,
  ): Promise<string | null> {
    const invite = await this.find(clinicId);
    await this.confirmation.confirmPassword(auth, password, client);
    const changes = {
      ...(name !== invite.name && { name }),
      ...(email !== invite.email && { email }),
    };
    if (changes.email) {
      return this.renew(
        auth,
        invite,
        changes,
        'clinic.holder_invite_updated',
        client,
      );
    }
    if (changes.name) {
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.clinicInvite.updateMany({
          where: { id: invite.id, status: invite.status },
          data: changes,
        });
        if (count === 0) throw inviteInvalid();
        await this.record(
          tx,
          auth,
          invite,
          'clinic.holder_invite_updated',
          client,
          ['name'],
        );
      });
    }
    return null;
  }

  private async renew(
    auth: AuthSession,
    invite: FoundInvite,
    changes: { name?: string; email?: string },
    action: AuditAction,
    client: ClientInfo,
  ): Promise<string> {
    const { id, clinicId, clinic } = invite;
    const email = changes.email ?? invite.email;
    const hasAccount = await this.assertCanHold(email);
    this.limiter.check(email);
    const { token, data } = newInviteLink(clinicId);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.clinicInvite.updateMany({
        where: {
          ...{ id, tokenHash: invite.tokenHash },
          status: { not: 'ACCEPTED' },
        },
        data: {
          ...{ ...changes, ...data, status: 'PENDING', canceledAt: null },
          sendCount: invite.sendCount + 1,
          newInviteRequestedAt: null,
          invitedById: auth.user.id,
        },
      });
      if (count === 0) throw inviteInvalid();
      await this.record(tx, auth, invite, action, client, Object.keys(changes));
    });
    this.limiter.count(email);
    this.notifier.send(
      holderInviteEmail({
        ...{ to: email, name: changes.name ?? invite.name },
        ...{ clinic, hasAccount, token, expiresAt: data.expiresAt },
      }),
    );
    return inviteUrl(token);
  }

  /** O convite de quem vai ser titular, enquanto ninguém o aceitou. */
  private async find(clinicId: string): Promise<FoundInvite> {
    const invite = await this.prisma.clinicInvite.findFirst({
      where: {
        ...{ clinicId, becomesHolder: true },
        status: { not: 'ACCEPTED' },
      },
      include: { clinic: { select: { name: true, timezone: true } } },
    });
    if (!invite) throw inviteInvalid();
    return invite;
  }

  /** Diz se já há uma conta com este e-mail. A da plataforma não serve. */
  private async assertCanHold(email: string): Promise<boolean> {
    const account = await this.prisma.user.findUnique({
      where: { email },
      select: { platformRole: true },
    });
    if (!account?.platformRole) return account !== null;
    throw new DomainException({
      code: ErrorCode.FORBIDDEN,
      message:
        'A conta da equipe da DaskClinic não entra em clínicas. Use outro e-mail.',
    });
  }

  private record(
    tx: Prisma.TransactionClient,
    auth: AuthSession,
    { id, clinicId }: FoundInvite,
    action: AuditAction,
    client: ClientInfo,
    fields: string[],
  ): Promise<void> {
    return this.audit.record(
      tx,
      { clinicIds: [clinicId], platform: true },
      {
        action,
        actorId: auth.user.id,
        entity: { type: 'ClinicInvite', id },
        details: { byPlatform: true, ...(fields.length > 0 && { fields }) },
        client,
        onPlatform: { aboutClinic: clinicId },
      },
    );
  }
}

type FoundInvite = ClinicInvite & {
  clinic: { name: string; timezone: string };
};
