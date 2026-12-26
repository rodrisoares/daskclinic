import { Injectable, Logger } from '@nestjs/common';
import { type ClinicRole, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  runAsClinic,
  runAsSystem,
  runAsUserInClinic,
} from '../../common/context/request-context';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { inBackground } from '../../common/utils/in-background';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuditAction } from '../audit/audit-actions';
import { AuditService } from '../audit/audit.service';
import {
  EmailChangeService,
  OPEN_BY_CODE,
} from '../auth/account/email-change.service';
import type {
  AccountPerson,
  AuthSession,
  ClientInfo,
} from '../auth/auth-types';
import { supportClosed } from '../auth/auth-messages';
import { ConfirmationService } from '../auth/confirmation.service';
import { isEmailTaken } from '../auth/email-in-use';
import { PasswordHasher } from '../auth/password-hasher';
import { editedByTeamEmail } from '../auth/security-emails';
import { SecurityNotifier } from '../auth/security-notifier';
import { SessionService } from '../auth/session.service';
import { NotificationsService } from '../notifications/notifications.service';
import { syncAgendaProfile } from '../professionals/agenda-profile';
import { SupportAccessStore } from '../support-access/support-access.store';
import { assertFreeSeat, lockSeats, takesSeat } from './seats';
import {
  activeMembership,
  alreadyInTeam,
  assertCanManage,
  teamChanged,
} from './team-access';
import { cancelOwnershipRequest } from './ownership-request';
import { reactivatedEmail, roleChangedText } from './team-texts';
import type { CreateMemberDto, UpdateMemberDto } from './team.dto';

export const TEMP_PASSWORD_TTL_MS = 24 * 60 * 60_000;

const MEMBER_SELECT = {
  id: true,
  role: true,
  isHolder: true,
  alsoAttends: true,
  isActive: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      platformRole: true,
      mustChangePassword: true,
      memberships: {
        where: { isActive: true },
        select: {
          role: true,
          clinic: { select: { id: true, timezone: true } },
        },
      },
    },
  },
} as const;

/** O que os donos fazem com quem já está na equipe, e as vagas. */
@Injectable()
export class TeamService {
  private readonly logger = new Logger(TeamService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly hasher: PasswordHasher,
    private readonly confirmation: ConfirmationService,
    private readonly sessions: SessionService,
    private readonly emails: EmailChangeService,
    private readonly notifier: SecurityNotifier,
    private readonly notifications: NotificationsService,
    private readonly supportAccess: SupportAccessStore,
  ) {}

  /** Cria a conta com uma senha temporária, que o dono passa à pessoa. */
  async create(
    auth: AuthSession,
    { name, email, role, alsoAttends = false, tempPassword }: CreateMemberDto,
    client: ClientInfo,
  ): Promise<void> {
    const clinicId = activeMembership(auth).clinic.id;
    assertCanManage(auth, role);
    await this.assertNotInTeam(clinicId, email);
    if (await isEmailTaken(this.prisma, email)) throw emailHasAccount();
    const person = { role, alsoAttends: role === 'OWNER' && alsoAttends };
    const passwordHash = await this.hasher.hash(tempPassword);
    const userId = randomUUID();
    const memberId = randomUUID();
    const now = new Date();
    try {
      await runAsUserInClinic(userId, clinicId, () =>
        this.prisma.$transaction(async (tx) => {
          const seats = await lockSeats(tx, clinicId);
          if (takesSeat(person)) await assertFreeSeat(tx, clinicId, seats);
          await tx.user.create({
            data: {
              id: userId,
              name,
              email,
              passwordHash,
              mustChangePassword: true,
              tempPasswordExpiresAt: new Date(
                now.getTime() + TEMP_PASSWORD_TTL_MS,
              ),
              tempPasswordSetById: auth.user.id,
            },
            select: { id: true },
          });
          await tx.clinicMember.create({
            data: { id: memberId, clinicId, userId, ...person, joinedAt: now },
            select: { id: true },
          });
          await syncAgendaProfile(tx, clinicId, { id: memberId });
          await this.record(tx, auth, client, 'team.member_created', memberId, {
            ...person,
          });
        }),
      );
    } catch (err: unknown) {
      if (isUniqueViolation(err)) throw emailHasAccount();
      throw err;
    }
  }

  /** Outra senha temporária, enquanto a pessoa não criou a dela. */
  async setTempPassword(
    auth: AuthSession,
    id: string,
    tempPassword: string,
    client: ClientInfo,
  ): Promise<void> {
    const { clinicId, member } = await this.target(auth, id);
    const { user } = member;
    // Com outra clínica no meio, a senha abriria também o que é dela.
    const isOnlyHere = user.memberships.every(
      ({ clinic }) => clinic.id === clinicId,
    );
    if (!member.isActive || !user.mustChangePassword || !isOnlyHere) {
      throw teamChanged();
    }
    const passwordHash = await this.hasher.hash(tempPassword);
    await runAsUserInClinic(user.id, clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.user.updateMany({
          where: { id: user.id, mustChangePassword: true },
          data: {
            passwordHash,
            tempPasswordExpiresAt: new Date(Date.now() + TEMP_PASSWORD_TTL_MS),
            tempPasswordSetById: auth.user.id,
          },
        });
        if (count === 0) throw teamChanged();
        await this.record(tx, auth, client, 'team.temp_password_set', id);
      }),
    );
    await this.sessions.revokeAll(user.id, 'temp_password_set');
  }

  /** Nome e celular mudam na hora. O e-mail espera a pessoa confirmar. */
  async update(
    auth: AuthSession,
    id: string,
    { password, name, phone, email }: UpdateMemberDto,
    client: ClientInfo,
  ): Promise<void> {
    const { clinicId, clinicName, member } = await this.target(auth, id);
    const { user } = member;
    if (user.id === auth.user.id) {
      throw new DomainException({
        code: ErrorCode.FORBIDDEN,
        message: 'Os seus dados, você muda no Meu perfil.',
      });
    }
    const newEmail = email === user.email ? undefined : email;
    if (newEmail && auth.support) throw supportClosed();
    await this.confirmation.confirmPassword(auth, password, client);
    const fields = [
      ...(name === undefined || name === user.name ? [] : ['name']),
      ...(phone === undefined || phone === user.phone ? [] : ['phone']),
    ];
    if (newEmail) {
      await this.assertNotInTeam(clinicId, newEmail);
      this.emails.assertCanRequest(user.id);
    }
    const editor = {
      id: auth.user.id,
      name: auth.user.name,
      clinic: { id: clinicId, name: clinicName },
    };
    if (fields.length > 0) {
      await runAsUserInClinic(user.id, clinicId, () =>
        this.prisma.$transaction(async (tx) => {
          await tx.user.updateMany({
            where: { id: user.id },
            data: { name, phone },
          });
          await this.recordAccount(
            tx,
            { auth, client, clinicId },
            member,
            'team.member_updated',
            // Só quais: os valores são dados pessoais.
            { fields },
          );
        }),
      );
      const what = fields
        .map((field) => (field === 'name' ? 'o seu nome' : 'o seu celular'))
        .join(' e ');
      this.notifier.changedByTeam(
        accountOf(member),
        'account_edited',
        editedByTeamEmail(user.email, editor, what),
      );
    }
    if (newEmail) {
      await runAsClinic(clinicId, () =>
        this.prisma.$transaction((tx) =>
          this.record(tx, auth, client, 'team.email_change_requested', id),
        ),
      );
      await this.emails.request(accountOf(member), newEmail, editor);
    }
  }

  /** Desiste da troca de e-mail que esta clínica pediu. */
  async cancelEmailChange(
    auth: AuthSession,
    id: string,
    client: ClientInfo,
  ): Promise<void> {
    const { clinicId, member } = await this.target(auth, id);
    const userId = member.user.id;
    await runAsUserInClinic(userId, clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.emailChangeRequest.updateMany({
          where: { userId, requestedClinicId: clinicId, ...OPEN_BY_CODE },
          data: { canceledAt: new Date() },
        });
        if (count === 0) return;
        await this.record(tx, auth, client, 'team.email_change_canceled', id);
      }),
    );
  }

  async changeRole(
    auth: AuthSession,
    id: string,
    role: ClinicRole,
    client: ClientInfo,
  ): Promise<void> {
    const { clinicId, clinicName, member } = await this.target(auth, id);
    assertCanManage(auth, role);
    assertNotHolder(member);
    if (!member.isActive) throw teamChanged();
    if (member.role === role) return;
    await runAsClinic(clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        const seats = await lockSeats(tx, clinicId);
        // Quem vira dono começa sem atender. Quem já ocupava a vaga a mantém.
        const next = { role, alsoAttends: false };
        if (takesSeat(next) && !takesSeat(member)) {
          await assertFreeSeat(tx, clinicId, seats);
        }
        const { count } = await tx.clinicMember.updateMany({
          where: {
            ...{ id, clinicId, role: member.role },
            isActive: true,
            isHolder: false,
          },
          data: next,
        });
        if (count === 0) throw teamChanged();
        await syncAgendaProfile(tx, clinicId, { id });
        await this.record(tx, auth, client, 'team.role_changed', id, {
          from: member.role,
          to: role,
        });
        await this.cancelOwnership(tx, auth, client, member.user.id);
      }),
    );
    inBackground(this.logger, 'aviso de papel', () =>
      this.notifications.send(member.user.id, [
        {
          clinicId,
          kind: 'team.role_changed',
          category: 'team',
          ...roleChangedText(role, clinicName),
          link: '/app',
          screen: 'Início',
        },
      ]),
    );
  }

  /** O acesso cai no próximo pedido: cada um confere o vínculo no banco. */
  async deactivate(
    auth: AuthSession,
    id: string,
    client: ClientInfo,
  ): Promise<void> {
    const { clinicId, member } = await this.target(auth, id);
    assertNotHolder(member);
    if (!member.isActive) return;
    await runAsClinic(clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        await lockSeats(tx, clinicId);
        const { count } = await tx.clinicMember.updateMany({
          where: {
            ...{ id, clinicId, role: member.role },
            isActive: true,
            isHolder: false,
          },
          data: {
            isActive: false,
            deactivatedAt: new Date(),
            deactivatedById: auth.user.id,
          },
        });
        if (count === 0) throw teamChanged();
        await syncAgendaProfile(tx, clinicId, { id });
        await this.record(tx, auth, client, 'team.member_deactivated', id);
        await this.cancelOwnership(tx, auth, client, member.user.id);
      }),
    );
    // Quem estava sendo visto pelo suporte: o aviso do fim chega já à tela.
    inBackground(this.logger, 'fim do acesso de suporte', async () => {
      await this.supportAccess.sweep(new Date());
    });
  }

  async reactivate(
    auth: AuthSession,
    id: string,
    client: ClientInfo,
  ): Promise<void> {
    const { clinicId, clinicName, member } = await this.target(auth, id);
    if (member.isActive) return;
    const changed = await runAsClinic(clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        const seats = await lockSeats(tx, clinicId);
        if (takesSeat(member)) await assertFreeSeat(tx, clinicId, seats);
        const { count } = await tx.clinicMember.updateMany({
          where: { id, clinicId, role: member.role, isActive: false },
          data: { isActive: true, deactivatedAt: null, deactivatedById: null },
        });
        if (count === 0) return false;
        await syncAgendaProfile(tx, clinicId, { id });
        await this.record(tx, auth, client, 'team.member_reactivated', id);
        return true;
      }),
    );
    if (changed) {
      this.notifier.send(reactivatedEmail(member.user.email, clinicName));
    }
  }

  /** O "Eu também atendo", de quem é dono, para si. */
  async setAttendance(
    auth: AuthSession,
    alsoAttends: boolean,
    client: ClientInfo,
  ): Promise<void> {
    const { role, clinic } = activeMembership(auth);
    if (role !== 'OWNER') {
      throw new DomainException({
        code: ErrorCode.FORBIDDEN,
        message: 'Só um dono liga o "Eu também atendo".',
      });
    }
    await runAsClinic(clinic.id, () =>
      this.prisma.$transaction((tx) =>
        this.setAttendanceWithin(tx, auth, alsoAttends, client),
      ),
    );
  }

  /** Dentro de uma gravação que já começou. Diz se mudou. */
  async setAttendanceWithin(
    tx: Prisma.TransactionClient,
    auth: AuthSession,
    alsoAttends: boolean,
    client: ClientInfo,
  ): Promise<boolean> {
    const { id, clinic } = activeMembership(auth);
    const clinicId = clinic.id;
    const seats = await lockSeats(tx, clinicId);
    const where = { id, clinicId, isActive: true, role: 'OWNER' as const };
    const isChange = await tx.clinicMember.count({
      where: { ...where, alsoAttends: !alsoAttends },
    });
    if (isChange === 0) return false;
    if (alsoAttends) await assertFreeSeat(tx, clinicId, seats);
    await tx.clinicMember.updateMany({ where, data: { alsoAttends } });
    await syncAgendaProfile(tx, clinicId, { id });
    await this.record(tx, auth, client, 'team.attendance_changed', id, {
      alsoAttends,
    });
    return true;
  }

  /** Para quem perdeu o celular e os códigos de recuperação. */
  async disableTwoFactor(
    auth: AuthSession,
    id: string,
    password: string,
    client: ClientInfo,
  ): Promise<void> {
    const { clinicId, member } = await this.target(auth, id);
    const { user } = member;
    if (
      member.role === 'OWNER' ||
      user.platformRole ||
      user.memberships.some(({ role }) => role === 'OWNER')
    ) {
      throw new DomainException({
        code: ErrorCode.FORBIDDEN,
        message:
          'O 2FA desta pessoa só o suporte desliga, depois de confirmar a identidade.',
      });
    }
    if (!member.isActive) throw teamChanged();
    await this.confirmation.confirmPassword(auth, password, client);
    await runAsUserInClinic(user.id, clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.userTwoFactor.deleteMany({
          where: { userId: user.id },
        });
        if (count === 0) {
          throw new DomainException({
            code: ErrorCode.TWO_FACTOR_NOT_ENABLED,
            message: 'O 2FA desta pessoa já está desligado.',
          });
        }
        await this.recordAccount(
          tx,
          { auth, client, clinicId },
          member,
          'team.two_factor_disabled',
        );
      }),
    );
    this.notifier.notify('two-factor-disabled', accountOf(member), client);
  }

  /** Mais uma vaga. Repetir o mesmo pedido (dois cliques) não cria outra. */
  async increaseSeats(
    auth: AuthSession,
    seats: number,
    client: ClientInfo,
  ): Promise<void> {
    const { clinic } = activeMembership(auth);
    const clinicId = clinic.id;
    await runAsClinic(clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        const from = await lockSeats(tx, clinicId);
        if (from === seats) return;
        if (from !== seats - 1) {
          throw new DomainException({
            code: ErrorCode.CONFLICT,
            message:
              'A quantidade de vagas mudou. Confira o valor e tente de novo.',
          });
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
        await this.audit.record(
          tx,
          { clinicIds: [clinicId], platform: false },
          {
            action: 'clinic.seats_changed',
            actorId: auth.user.id,
            entity: { type: 'Clinic', id: clinicId },
            details: { from, to: seats },
            client,
          },
        );
      }),
    );
  }

  /** Está na equipe quem tem vínculo, convite aberto ou uma troca a confirmar. */
  async assertNotInTeam(
    clinicId: string,
    email: string,
    exceptInviteId?: string,
  ): Promise<void> {
    const [member, change] = await runAsSystem(() =>
      Promise.all([
        this.prisma.clinicMember.findFirst({
          where: { clinicId, user: { email } },
          select: { id: true },
        }),
        this.prisma.emailChangeRequest.findFirst({
          where: {
            newEmail: email,
            requestedClinicId: clinicId,
            ...OPEN_BY_CODE,
          },
          select: { id: true },
        }),
      ]),
    );
    const invite = await runAsClinic(clinicId, () =>
      this.prisma.clinicInvite.findFirst({
        where: {
          ...{ clinicId, email, status: 'PENDING' },
          ...(exceptInviteId && { id: { not: exceptInviteId } }),
        },
        select: { id: true },
      }),
    );
    if (member ?? change ?? invite) throw alreadyInTeam();
  }

  /** A pessoa, se for desta clínica e se quem pede puder mexer nela. */
  private async target(auth: AuthSession, id: string) {
    const { clinic } = activeMembership(auth);
    const member = await runAsSystem(() =>
      this.prisma.clinicMember.findFirst({
        where: { id, clinicId: clinic.id },
        select: MEMBER_SELECT,
      }),
    );
    if (!member) {
      throw new DomainException({
        code: ErrorCode.NOT_FOUND,
        message: 'Esta pessoa não está na equipe.',
      });
    }
    assertCanManage(auth, member.role);
    return { clinicId: clinic.id, clinicName: clinic.name, member };
  }

  /** Só um dono ativo recebe a titularidade: o pedido aberto para ele cai. */
  private async cancelOwnership(
    tx: Prisma.TransactionClient,
    auth: AuthSession,
    client: ClientInfo,
    toUserId: string,
  ): Promise<void> {
    const clinicId = activeMembership(auth).clinic.id;
    const id = await cancelOwnershipRequest(tx, { clinicId, toUserId });
    if (!id) return;
    await this.audit.record(
      tx,
      { clinicIds: [clinicId], platform: false },
      {
        action: 'ownership.canceled',
        actorId: auth.user.id,
        entity: { type: 'OwnershipTransfer', id },
        details: { toUserId, automatic: true },
        client,
      },
    );
  }

  private record(
    tx: Prisma.TransactionClient,
    auth: AuthSession,
    client: ClientInfo,
    action: AuditAction,
    memberId: string,
    details?: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record(
      tx,
      { clinicIds: [activeMembership(auth).clinic.id], platform: false },
      {
        ...{ action, details, client },
        actorId: auth.user.id,
        entity: { type: 'ClinicMember', id: memberId },
      },
    );
  }

  /**
   * O que muda na conta aparece em todas as clínicas da pessoa. Só a daqui
   * mostra quem fez: as outras não conhecem esta equipe.
   */
  private async recordAccount(
    tx: Prisma.TransactionClient,
    { auth, client, clinicId }: Actor,
    { id, user }: Member,
    action: AuditAction,
    details?: Prisma.InputJsonObject,
  ): Promise<void> {
    await this.record(tx, auth, client, action, id, details);
    await this.audit.record(
      tx,
      {
        clinicIds: user.memberships
          .map(({ clinic }) => clinic.id)
          .filter((other) => other !== clinicId),
        platform: user.platformRole !== null,
      },
      {
        action,
        actorId: null,
        entity: { type: 'User', id: user.id },
        details: { ...details, byAnotherClinic: true },
        client: { ip: '', userAgent: '' },
      },
    );
  }
}

interface Actor {
  auth: AuthSession;
  client: ClientInfo;
  clinicId: string;
}

type Member = Prisma.ClinicMemberGetPayload<{ select: typeof MEMBER_SELECT }>;

const accountOf = ({ user }: Member): AccountPerson => user;

function assertNotHolder({ isHolder }: { isHolder: boolean }): void {
  if (!isHolder) return;
  throw new DomainException({
    code: ErrorCode.FORBIDDEN,
    message:
      'Quem é titular só muda de papel ou sai depois de transferir a titularidade.',
  });
}

const emailHasAccount = () =>
  new DomainException({
    code: ErrorCode.EMAIL_HAS_ACCOUNT,
    message: 'Este e-mail já tem conta na DaskClinic. Envie um convite.',
  });

export const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
