import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { runAsUser } from '../../../common/context/request-context';
import { DomainException } from '../../../common/errors/domain.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AuditAction } from '../../audit/audit-actions';
import { AuditService } from '../../audit/audit.service';
import { EmailChangeService } from '../../auth/account/email-change.service';
import type { AuthSession, ClientInfo } from '../../auth/auth-types';
import { ConfirmationService } from '../../auth/confirmation.service';
import { isEmailTaken } from '../../auth/email-in-use';
import { SecurityNotifier } from '../../auth/security-notifier';
import type { ChangeAccessEmailDto, SupportAccessDto } from './clinics.dto';

/**
 * O acesso de alguém da clínica, para quem a clínica não consegue ajudar. A
 * identidade é confirmada antes, por fora, e fica registrada.
 */
@Injectable()
export class ClinicSupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly confirmation: ConfirmationService,
    private readonly emails: EmailChangeService,
    private readonly notifier: SecurityNotifier,
  ) {}

  /** O e-mail novo recebe um link, e só vale depois do clique. */
  async changeEmail(
    auth: AuthSession,
    clinicId: string,
    memberId: string,
    { newEmail, identity, reason, password }: ChangeAccessEmailDto,
    client: ClientInfo,
  ): Promise<void> {
    const person = await this.find(clinicId, memberId);
    if (newEmail === person.email) {
      throw new DomainException({
        code: ErrorCode.EMAIL_UNCHANGED,
        message: 'O e-mail novo é igual ao atual.',
      });
    }
    if (await isEmailTaken(this.prisma, newEmail, person.id)) {
      const sameClinic = await this.prisma.clinicMember.count({
        where: { clinicId, user: { email: newEmail } },
      });
      throw new DomainException({
        code: ErrorCode.ALREADY_EXISTS,
        message:
          sameClinic > 0
            ? 'Esse e-mail já é de outra pessoa da clínica.'
            : 'Esse e-mail já é de outra conta.',
      });
    }
    this.emails.assertCanRequest(person.id, 'link');
    await this.confirmation.confirmPassword(auth, password, client);
    await this.prisma.$transaction((tx) =>
      this.record(tx, auth, clinicId, person, client, {
        action: 'team.email_change_requested',
        ...{ identity, reason },
      }),
    );
    await this.emails.requestBySupport(person, newEmail, {
      id: auth.user.id,
      clinicId,
    });
  }

  /** Para quem perdeu o aplicativo e os códigos, dono ou não. */
  async disableTwoFactor(
    auth: AuthSession,
    clinicId: string,
    memberId: string,
    { identity, reason, password }: SupportAccessDto,
    client: ClientInfo,
  ): Promise<void> {
    const person = await this.find(clinicId, memberId);
    await this.confirmation.confirmPassword(auth, password, client);
    await runAsUser(person.id, () =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.userTwoFactor.deleteMany({
          where: { userId: person.id },
        });
        if (count === 0) {
          throw new DomainException({
            code: ErrorCode.TWO_FACTOR_NOT_ENABLED,
            message: 'O 2FA desta pessoa já está desligado.',
          });
        }
        await this.record(tx, auth, clinicId, person, client, {
          action: 'team.two_factor_disabled',
          ...{ identity, reason },
        });
      }),
    );
    this.notifier.notify('two-factor-disabled', person, client);
  }

  private async find(clinicId: string, memberId: string) {
    const member = await this.prisma.clinicMember.findFirst({
      where: { id: memberId, clinicId, isActive: true },
      select: {
        user: {
          select: {
            id: true,
            email: true,
            platformRole: true,
            memberships: {
              where: { isActive: true },
              select: { clinic: { select: { id: true, timezone: true } } },
            },
          },
        },
      },
    });
    if (member) return member.user;
    throw new DomainException({
      code: ErrorCode.CONFLICT,
      message: 'Esta pessoa não está mais ativa na clínica.',
    });
  }

  /** A conta é a mesma em todas as clínicas da pessoa: todas ficam sabendo. */
  private record(
    tx: Prisma.TransactionClient,
    auth: AuthSession,
    clinicId: string,
    person: { id: string; memberships: { clinic: { id: string } }[] },
    client: ClientInfo,
    {
      action,
      identity,
      reason,
    }: { action: AuditAction; identity: string; reason: string },
  ): Promise<void> {
    return this.audit.record(
      tx,
      {
        clinicIds: person.memberships.map(({ clinic }) => clinic.id),
        platform: true,
      },
      {
        action,
        actorId: auth.user.id,
        entity: { type: 'User', id: person.id },
        details: { identity, byPlatform: true },
        client,
        onPlatform: { aboutClinic: clinicId, reason },
      },
    );
  }
}
