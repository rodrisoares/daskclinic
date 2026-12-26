import { Injectable } from '@nestjs/common';
import type { ClinicInvite, Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { runAsClinic } from '../../common/context/request-context';
import { sha256 } from '../../common/crypto/sha256';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { fieldErrors } from '../../common/errors/field-error';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuditAction } from '../audit/audit-actions';
import { AuditService } from '../audit/audit.service';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { ConfirmationService } from '../auth/confirmation.service';
import { SecurityNotifier } from '../auth/security-notifier';
import { SendLimiter } from '../auth/send-limiter';
import { assertFreeSeat, lockSeats, takesSeat } from './seats';
import {
  activeMembership,
  alreadyInTeam,
  assertCanManage,
  inviteInvalid,
} from './team-access';
import { inviteEmail } from './team-texts';
import type { InvitePersonDto, UpdateInviteDto } from './team.dto';
import { isUniqueViolation, TeamService } from './team.service';

export const INVITE_TTL_MS = 7 * 24 * 60 * 60_000;
/** O primeiro envio também conta. */
export const MAX_SENDS_PER_HOUR = 3;

/** O convite por e-mail, do lado de quem convida. */
@Injectable()
export class InvitesService {
  private readonly limiter = new SendLimiter(MAX_SENDS_PER_HOUR);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly confirmation: ConfirmationService,
    private readonly notifier: SecurityNotifier,
    private readonly team: TeamService,
  ) {}

  async create(
    auth: AuthSession,
    person: InvitePersonDto,
    client: ClientInfo,
  ): Promise<void> {
    const clinicId = activeMembership(auth).clinic.id;
    assertCanManage(auth, person.role);
    await this.team.assertNotInTeam(clinicId, person.email);
    this.checkSendLimit(person.email);
    await this.invite(auth, [person], client);
  }

  /** Vários de uma vez: ou todos saem, ou nenhum, com o erro em cada linha. */
  async createMany(
    auth: AuthSession,
    people: InvitePersonDto[],
    client: ClientInfo,
  ): Promise<void> {
    const clinicId = activeMembership(auth).clinic.id;
    assertCanManage(auth, ...people.map(({ role }) => role));
    const problems: Record<string, string> = {};
    for (const [i, { email }] of people.entries()) {
      try {
        if (people.findIndex((other) => other.email === email) < i) {
          problems[`people.${i}.email`] = 'Este e-mail já está na lista.';
          continue;
        }
        await this.team.assertNotInTeam(clinicId, email);
        this.checkSendLimit(email);
      } catch (err: unknown) {
        if (!(err instanceof DomainException)) throw err;
        problems[`people.${i}.email`] = err.message;
      }
    }
    if (Object.keys(problems).length > 0) throw fieldErrors(problems);
    await this.invite(auth, people, client);
  }

  private async invite(
    auth: AuthSession,
    people: InvitePersonDto[],
    client: ClientInfo,
  ): Promise<void> {
    if (people.length === 0) return;
    const clinicId = activeMembership(auth).clinic.id;
    const sent = await this.inClinic(clinicId, async (tx) => {
      const seats = await lockSeats(tx, clinicId);
      const created: { invite: ClinicInvite; token: string }[] = [];
      for (const { name, email, role, alsoAttends = false } of people) {
        const person = { role, alsoAttends: role === 'OWNER' && alsoAttends };
        if (takesSeat(person)) await assertFreeSeat(tx, clinicId, seats);
        const { token, data } = newInviteLink(clinicId);
        const invite = await tx.clinicInvite.create({
          data: {
            ...{ clinicId, name, email, ...person, ...data },
            invitedById: auth.user.id,
          },
        });
        await this.record(tx, auth, client, 'team.invited', invite.id, person);
        created.push({ invite, token });
      }
      return created;
    });
    for (const { invite, token } of sent) this.deliver(auth, invite, token);
  }

  /** Outro link, por mais 7 dias. O anterior para de funcionar. */
  async resend(
    auth: AuthSession,
    id: string,
    client: ClientInfo,
  ): Promise<void> {
    const invite = await this.find(auth, id);
    this.checkSendLimit(invite.email);
    await this.renew(auth, invite, {}, 'team.invite_resent', client);
  }

  /** Corrigir o e-mail manda um convite novo. Só o nome não manda nada. */
  async update(
    auth: AuthSession,
    id: string,
    { password, name, email }: UpdateInviteDto,
    client: ClientInfo,
  ): Promise<void> {
    const invite = await this.find(auth, id);
    const { clinicId } = invite;
    await this.confirmation.confirmPassword(auth, password, client);
    const newEmail = email === invite.email ? undefined : email;
    const newName = name === invite.name ? undefined : name;
    if (newEmail) {
      await this.team.assertNotInTeam(clinicId, newEmail, id);
      this.checkSendLimit(newEmail);
      await this.renew(
        auth,
        invite,
        { name: newName, email: newEmail },
        'team.invite_updated',
        client,
      );
      return;
    }
    if (!newName) return;
    await this.inClinic(clinicId, async (tx) => {
      const { count } = await tx.clinicInvite.updateMany({
        where: { id, status: 'PENDING' },
        data: { name: newName },
      });
      if (count === 0) throw inviteInvalid();
      await this.record(tx, auth, client, 'team.invite_updated', id, {
        fields: ['name'],
      });
    });
  }

  /** Cancela o pendente ou descarta o vencido. A vaga fica livre. */
  async cancel(
    auth: AuthSession,
    id: string,
    client: ClientInfo,
  ): Promise<void> {
    const { clinicId } = await this.find(auth, id);
    await this.inClinic(clinicId, async (tx) => {
      const { count } = await tx.clinicInvite.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: 'CANCELED', canceledAt: new Date() },
      });
      if (count === 0) throw inviteInvalid();
      await this.record(tx, auth, client, 'team.invite_canceled', id);
    });
  }

  private async renew(
    auth: AuthSession,
    invite: ClinicInvite,
    changes: { name?: string; email?: string },
    action: AuditAction,
    client: ClientInfo,
  ): Promise<void> {
    const { id, clinicId } = invite;
    const { token, data } = newInviteLink(clinicId);
    await this.inClinic(clinicId, async (tx) => {
      const seats = await lockSeats(tx, clinicId);
      // O vencido já soltou a vaga dele. O pendente a mantém.
      if (takesSeat(invite) && invite.expiresAt.getTime() <= Date.now()) {
        await assertFreeSeat(tx, clinicId, seats);
      }
      const { count } = await tx.clinicInvite.updateMany({
        where: { id, status: 'PENDING', tokenHash: invite.tokenHash },
        data: {
          ...changes,
          ...data,
          sendCount: invite.sendCount + 1,
          newInviteRequestedAt: null,
          // Os avisos do convite vão para quem o mandou por último.
          invitedById: auth.user.id,
        },
      });
      if (count === 0) throw inviteInvalid();
      const fields = Object.entries(changes).flatMap(([key, value]) =>
        value === undefined ? [] : [key],
      );
      await this.record(
        tx,
        auth,
        client,
        action,
        id,
        fields.length > 0 ? { fields } : undefined,
      );
    });
    this.deliver(
      auth,
      {
        ...invite,
        email: changes.email ?? invite.email,
        expiresAt: data.expiresAt,
      },
      token,
    );
  }

  private deliver(
    auth: AuthSession,
    { email, role, expiresAt }: ClinicInvite,
    token: string,
  ): void {
    this.limiter.count(email);
    this.notifier.send(
      inviteEmail({
        ...{ to: email, inviter: auth.user.name, role, expiresAt, token },
        clinic: activeMembership(auth).clinic,
      }),
    );
  }

  private async find(auth: AuthSession, id: string): Promise<ClinicInvite> {
    const clinicId = activeMembership(auth).clinic.id;
    const invite = await runAsClinic(clinicId, () =>
      this.prisma.clinicInvite.findFirst({
        where: { id, clinicId, status: 'PENDING' },
      }),
    );
    if (!invite) throw inviteInvalid();
    assertCanManage(auth, invite.role);
    return invite;
  }

  private async inClinic<T>(
    clinicId: string,
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    try {
      return await runAsClinic(clinicId, () => this.prisma.$transaction(work));
    } catch (err: unknown) {
      // Outro dono convidou o mesmo e-mail neste instante.
      if (isUniqueViolation(err)) throw alreadyInTeam();
      throw err;
    }
  }

  private checkSendLimit(email: string): void {
    const retryInSeconds = this.limiter.waitFor(email);
    if (retryInSeconds === 0) return;
    throw new DomainException({
      code: ErrorCode.RATE_LIMITED,
      message:
        this.limiter.fullFor(email) === null
          ? 'Este e-mail acabou de receber um convite. Espere um pouco para mandar outro.'
          : 'Este e-mail já recebeu 3 convites na última hora. Espere para mandar outro.',
      details: { retryInSeconds },
    });
  }

  private record(
    tx: Prisma.TransactionClient,
    auth: AuthSession,
    client: ClientInfo,
    action: AuditAction,
    inviteId: string,
    details?: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record(
      tx,
      { clinicIds: [activeMembership(auth).clinic.id], platform: false },
      {
        ...{ action, details, client },
        actorId: auth.user.id,
        entity: { type: 'ClinicInvite', id: inviteId },
      },
    );
  }
}

/**
 * O link leva a clínica junto do segredo: antes do login, é ela que diz ao
 * banco de quem é o convite.
 */
export function newInviteLink(clinicId: string) {
  const token = `${clinicId}.${randomBytes(32).toString('base64url')}`;
  const now = new Date();
  return {
    token,
    data: {
      tokenHash: sha256(token),
      expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
      lastSentAt: now,
    },
  };
}
