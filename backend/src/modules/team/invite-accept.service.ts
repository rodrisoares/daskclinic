import { Injectable, Logger } from '@nestjs/common';
import type { ClinicRole, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  runAsClinic,
  runAsSystem,
  runAsUserInClinic,
} from '../../common/context/request-context';
import { sha256 } from '../../common/crypto/sha256';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { inBackground } from '../../common/utils/in-background';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuditAction } from '../audit/audit-actions';
import { AuditService } from '../audit/audit.service';
import type { ClientInfo } from '../auth/auth-types';
import { isEmailTaken } from '../auth/email-in-use';
import {
  type BeforeEntering,
  type LoginPerson,
  type LoginResult,
  LoginService,
  type OpenedSession,
} from '../auth/login.service';
import { PasswordHasher } from '../auth/password-hasher';
import { SecurityNotifier } from '../auth/security-notifier';
import { SessionService } from '../auth/session.service';
import { NewClinicNotifier } from '../auth/signup/new-clinic-notifier';
import { trialEnd } from '../auth/signup/trial';
import { ACCEPTED_KINDS, type AcceptedKind } from '../legal/legal-documents';
import { LegalService } from '../legal/legal.service';
import {
  isReadOnly,
  SITUATION_SELECT,
  situationOf,
} from '../subscription/situation';
import {
  platformClinicLink,
  TEAM_LINK,
} from '../notifications/notification-types';
import { NotificationsService } from '../notifications/notifications.service';
import { syncAgendaProfile } from '../professionals/agenda-profile';
import { inviteInvalid } from './team-access';
import { holderInviteTexts, inviteNewsEmail, inviteTexts } from './team-texts';
import type {
  AcceptInviteDto,
  AcceptWithAccountDto,
  AcceptWithCodeDto,
} from './team.dto';
import { isUniqueViolation } from './team.service';

/** O contrato de tratamento de dados é só de quem é titular. */
const KINDS: readonly AcceptedKind[] = ['TERMS_OF_USE', 'PRIVACY_POLICY'];
const kindsOf = ({ becomesHolder }: { becomesHolder: boolean }) =>
  becomesHolder ? ACCEPTED_KINDS : KINDS;

/** O convite, como a página o mostra a quem abriu o link. */
export interface InvitePreview {
  clinicName: string;
  inviterName: string;
  role: ClinicRole;
  /** O super admin criou a clínica: quem aceita vira titular. */
  becomesHolder: boolean;
  alsoAttends: boolean;
  name: string;
  email: string;
  sentAt: Date;
  expiresAt: Date;
  isExpired: boolean;
  /** A clínica está sem assinatura válida ou bloqueada: só dá para recusar. */
  isClinicLocked: boolean;
  /** Já pediu um convite novo. */
  hasRequestedNew: boolean;
  /** Quem abriu o link lê este e-mail: pode saber se já tem conta. */
  hasAccount: boolean;
  /** As versões que a pessoa aceita ao entrar. */
  legalVersionIds: string[];
}

/** O convite por e-mail, do lado de quem o recebeu. */
@Injectable()
export class InviteAcceptService {
  private readonly logger = new Logger(InviteAcceptService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly hasher: PasswordHasher,
    private readonly legal: LegalService,
    private readonly logins: LoginService,
    private readonly sessions: SessionService,
    private readonly notifier: SecurityNotifier,
    private readonly notifications: NotificationsService,
    private readonly newClinics: NewClinicNotifier,
  ) {}

  async preview(token: string): Promise<InvitePreview> {
    const invite = await this.find(token);
    const [account, versions] = await Promise.all([
      runAsSystem(() =>
        this.prisma.user.findUnique({
          where: { email: invite.email },
          select: { id: true },
        }),
      ),
      this.legal.inForce(kindsOf(invite)),
    ]);
    return {
      clinicName: invite.clinic.name,
      inviterName: invite.becomesHolder
        ? 'A equipe da DaskClinic'
        : invite.invitedBy.name,
      role: invite.role,
      becomesHolder: invite.becomesHolder,
      alsoAttends: invite.alsoAttends,
      name: invite.name,
      email: invite.email,
      sentAt: invite.lastSentAt,
      expiresAt: invite.expiresAt,
      isExpired: isExpired(invite),
      isClinicLocked: isLocked(invite),
      hasRequestedNew: invite.newInviteRequestedAt !== null,
      hasAccount: account !== null,
      legalVersionIds: versions.map(({ id }) => id),
    };
  }

  /** Cria a conta e entra. O link já provou que o e-mail é da pessoa. */
  async accept(
    { token, name, password, acceptedVersionIds }: AcceptInviteDto,
    client: ClientInfo,
  ): Promise<OpenedSession> {
    const invite = await this.findOpen(token);
    await this.legal.assertInForce(acceptedVersionIds, kindsOf(invite));
    if (await isEmailTaken(this.prisma, invite.email)) throw accountExists();
    const passwordHash = await this.hasher.hash(password);
    const userId = randomUUID();
    const now = new Date();
    try {
      await this.join(invite, userId, acceptedVersionIds, client, (tx) =>
        tx.user.create({
          data: {
            ...{ id: userId, name, email: invite.email, passwordHash },
            passwordChangedAt: now,
            emailVerifiedAt: now,
          },
          select: { id: true },
        }),
      );
    } catch (err: unknown) {
      if (isUniqueViolation(err)) throw accountExists();
      throw err;
    }
    this.tellAccepted(invite, name);
    const { sessionId, tokens } = await this.sessions.open(
      {
        id: userId,
        platformRole: null,
        memberships: [{ clinic: { id: invite.clinicId } }],
      },
      { method: 'PASSWORD', passwordFailures: 0, codeFailures: 0 },
      false,
      client,
    );
    return { kind: 'session', userId, sessionId, tokens };
  }

  /** Com a conta que a pessoa já tem: a senha e, se houver, o código. */
  async acceptWithAccount(
    { token, password, captchaToken, acceptedVersionIds }: AcceptWithAccountDto,
    client: ClientInfo,
  ): Promise<LoginResult> {
    const invite = await this.findOpen(token);
    await this.legal.assertInForce(acceptedVersionIds, kindsOf(invite));
    const result = await this.logins.login(
      { email: invite.email, password, rememberMe: false, captchaToken },
      client,
      this.joinWith(invite, acceptedVersionIds, client),
    );
    if (result.kind === 'session') {
      await this.openClinic(result, invite.clinicId, client);
    }
    return result;
  }

  async acceptWithCode(
    { token, ticket, code, acceptedVersionIds }: AcceptWithCodeDto,
    client: ClientInfo,
  ): Promise<OpenedSession> {
    const invite = await this.findOpen(token);
    await this.legal.assertInForce(acceptedVersionIds, kindsOf(invite));
    const result = await this.logins.verifyCode(
      ticket,
      code,
      client,
      this.joinWith(invite, acceptedVersionIds, client),
    );
    await this.openClinic(result, invite.clinicId, client);
    return result;
  }

  /** O convite sai da lista da clínica, e a vaga fica livre. */
  async decline(token: string, client: ClientInfo): Promise<void> {
    const invite = await this.find(token);
    const declined = await this.change(invite, 'team.invite_declined', client, {
      status: 'CANCELED',
      canceledAt: new Date(),
    });
    if (!declined) throw inviteInvalid();
    if (invite.becomesHolder) {
      this.tellPlatform(
        invite,
        'invite_declined',
        holderInviteTexts.declined(invite.name, invite.clinic.name),
      );
      return;
    }
    this.tell(invite, 'invite_declined', {
      ...inviteTexts.declined(invite.name, invite.role),
    });
  }

  /** Num convite vencido. Pedir de novo não avisa outra vez. */
  async requestNew(token: string, client: ClientInfo): Promise<void> {
    const invite = await this.find(token);
    assertClinicOpen(invite);
    if (!isExpired(invite)) throw inviteInvalid();
    if (invite.newInviteRequestedAt) return;
    const changed = await this.change(
      invite,
      'team.invite_requested',
      client,
      { newInviteRequestedAt: new Date() },
      { newInviteRequestedAt: null },
    );
    // Dois cliques juntos: o segundo não avisa de novo.
    if (!changed) return;
    if (invite.becomesHolder) {
      this.tellPlatform(
        invite,
        'invite_requested',
        holderInviteTexts.requested(invite.name, invite.clinic.name),
      );
      return;
    }
    this.tell(invite, 'invite_requested', inviteTexts.requested(invite.name));
  }

  /** O que o login faz depois de a pessoa provar quem é. */
  private joinWith(
    invite: FoundInvite,
    versionIds: string[],
    client: ClientInfo,
  ): BeforeEntering {
    return async (person: LoginPerson) => {
      if (person.email !== invite.email) throw inviteInvalid();
      if (person.platformRole) {
        throw new DomainException({
          code: ErrorCode.FORBIDDEN,
          message:
            'A conta da equipe da DaskClinic não entra em clínicas. Peça o convite para outro e-mail.',
        });
      }
      await this.join(invite, person.id, versionIds, client);
      this.tellAccepted(invite, invite.name);
    };
  }

  /** O vínculo, os aceites e o convite gasto: ou tudo, ou nada. */
  private async join(
    invite: FoundInvite,
    userId: string,
    versionIds: string[],
    client: ClientInfo,
    createUser?: (tx: Prisma.TransactionClient) => Promise<unknown>,
  ): Promise<void> {
    const { id, clinicId, role, alsoAttends } = invite;
    const versions = await this.legal.versions(versionIds);
    const now = new Date();
    const trialEndsAt = trialEnd(now, invite.clinic.timezone);
    await runAsUserInClinic(userId, clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        await createUser?.(tx);
        const { count } = await tx.clinicInvite.updateMany({
          // Um reenvio ou um cancelamento no meio derruba este link.
          where: {
            ...{ id, tokenHash: invite.tokenHash, status: 'PENDING' },
            expiresAt: { gt: now },
          },
          data: {
            status: 'ACCEPTED',
            acceptedAt: now,
            acceptedUserId: userId,
          },
        });
        if (count === 0) throw inviteInvalid();
        const place = {
          ...{ role, alsoAttends, joinedAt: now },
          ...(invite.becomesHolder && { isHolder: true }),
        };
        const member = await tx.clinicMember.findFirst({
          where: { clinicId, userId },
          select: { id: true, isActive: true },
        });
        if (member?.isActive) {
          throw new DomainException({
            code: ErrorCode.CONFLICT,
            message: 'Você já faz parte desta clínica. Entre com a sua conta.',
          });
        }
        const memberId = member?.id ?? randomUUID();
        if (member) {
          await tx.clinicMember.updateMany({
            where: { id: memberId, clinicId },
            data: {
              ...place,
              isActive: true,
              deactivatedAt: null,
              deactivatedById: null,
            },
          });
        } else {
          await tx.clinicMember.create({
            data: { id: memberId, clinicId, userId, ...place },
            select: { id: true },
          });
        }
        await syncAgendaProfile(tx, clinicId, { id: memberId });
        await this.legal.recordEntry(
          tx,
          { userId, clinicId },
          versions,
          client,
          now,
        );
        await this.audit.record(
          tx,
          { clinicIds: [clinicId], platform: false },
          {
            action: 'team.joined',
            actorId: userId,
            entity: { type: 'ClinicMember', id: memberId },
            details: { role, alsoAttends },
            client,
          },
        );
        if (!invite.becomesHolder) return;
        await tx.subscription.updateMany({
          where: { clinicId, status: 'TRIAL', trialEndsAt: null },
          data: { trialStartedAt: now, trialEndsAt },
        });
        await this.audit.record(
          tx,
          { clinicIds: [clinicId], platform: true },
          {
            action: 'clinic.trial_started',
            actorId: userId,
            entity: { type: 'Clinic', id: clinicId },
            details: { trialEndsAt: trialEndsAt.toISOString() },
            client,
          },
        );
      }),
    );
    if (invite.becomesHolder) {
      const { name, timezone } = invite.clinic;
      this.newClinics.tell({ id: clinicId, name, timezone, trialEndsAt });
    }
  }

  /** Abre já a clínica do convite, e não a última usada. */
  private async openClinic(
    { userId, sessionId }: OpenedSession,
    clinicId: string,
    client: ClientInfo,
  ): Promise<void> {
    const auth = await this.sessions.load({ userId, sessionId });
    await this.sessions.selectClinic(auth, clinicId, client);
  }

  private async change(
    { id, clinicId, tokenHash, becomesHolder }: FoundInvite,
    action: AuditAction,
    client: ClientInfo,
    data: Prisma.ClinicInviteUpdateManyMutationInput,
    only: Prisma.ClinicInviteWhereInput = {},
  ): Promise<boolean> {
    return runAsClinic(clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.clinicInvite.updateMany({
          where: { id, tokenHash, status: 'PENDING', ...only },
          data,
        });
        if (count === 0) return false;
        await this.audit.record(
          tx,
          { clinicIds: [clinicId], platform: becomesHolder },
          {
            ...{ action, client },
            actorId: null,
            entity: { type: 'ClinicInvite', id },
            onPlatform: { aboutClinic: clinicId },
          },
        );
        return true;
      }),
    );
  }

  private tellAccepted(invite: FoundInvite, name: string): void {
    // De uma clínica nova, a plataforma já foi avisada.
    if (invite.becomesHolder) return;
    this.tell(invite, 'invite_accepted', inviteTexts.accepted(name), false);
  }

  /** Sem ninguém na clínica ainda, quem fica sabendo é o super admin. */
  private tellPlatform(
    { clinicId }: FoundInvite,
    kind: string,
    text: { title: string; body: string },
  ): void {
    inBackground(this.logger, `aviso ${kind} da plataforma`, () =>
      this.notifications.sendToSuperAdmins({
        kind: `clinics.${kind}`,
        category: 'clinics',
        ...text,
        link: platformClinicLink(clinicId),
        screen: 'Clínicas',
      }),
    );
  }

  /** Avisa quem convidou ou, se não é mais dono daqui, quem é titular. */
  private tell(
    { clinicId, clinic, invitedById }: FoundInvite,
    kind: string,
    text: { title: string; body: string },
    byEmail = true,
  ): void {
    inBackground(this.logger, `aviso ${kind}`, async () => {
      const owners = await runAsSystem(() =>
        this.prisma.clinicMember.findMany({
          where: { clinicId, role: 'OWNER', isActive: true },
          select: {
            userId: true,
            isHolder: true,
            user: { select: { email: true } },
          },
        }),
      );
      const reader =
        owners.find(({ userId }) => userId === invitedById) ??
        owners.find(({ isHolder }) => isHolder);
      if (!reader) return;
      if (byEmail) {
        this.notifier.send(
          inviteNewsEmail(reader.user.email, text, clinic.name),
        );
      }
      await this.notifications.send(reader.userId, [
        {
          clinicId,
          kind: `team.${kind}`,
          category: 'team',
          ...text,
          link: TEAM_LINK,
          screen: 'Usuários',
        },
      ]);
    });
  }

  private async findOpen(token: string): Promise<FoundInvite> {
    const invite = await this.find(token);
    assertClinicOpen(invite);
    if (!isExpired(invite)) return invite;
    throw new DomainException({
      code: ErrorCode.INVITE_EXPIRED,
      message: 'Este convite venceu. Peça um convite novo.',
    });
  }

  private async find(token: string) {
    const clinicId = CLINIC_OF_TOKEN.exec(token)?.[1];
    const invite =
      clinicId &&
      (await runAsClinic(clinicId, () =>
        this.prisma.clinicInvite.findFirst({
          where: { clinicId, tokenHash: sha256(token), status: 'PENDING' },
        }),
      ));
    if (!invite) throw inviteInvalid();
    const [clinic, invitedBy] = await runAsSystem(() =>
      Promise.all([
        this.prisma.clinic.findUniqueOrThrow({
          where: { id: clinicId },
          select: { name: true, ...SITUATION_SELECT },
        }),
        this.prisma.user.findUniqueOrThrow({
          where: { id: invite.invitedById },
          select: { name: true },
        }),
      ]),
    );
    return { ...invite, clinic, invitedBy };
  }
}

type FoundInvite = Awaited<ReturnType<InviteAcceptService['find']>>;

const CLINIC_OF_TOKEN =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\./;

const isExpired = ({ expiresAt }: { expiresAt: Date }) =>
  expiresAt.getTime() <= Date.now();

const isLocked = ({ clinic }: FoundInvite) => {
  const situation = situationOf(clinic);
  return situation === 'BLOCKED' || isReadOnly(situation);
};

/** O convite espera a clínica voltar, e o prazo dele não muda. */
function assertClinicOpen(invite: FoundInvite): void {
  if (!isLocked(invite)) return;
  throw new DomainException({
    code: ErrorCode.CLINIC_READ_ONLY,
    message:
      'A clínica não está aceitando convites agora. Fale com quem convidou você.',
  });
}

const accountExists = () =>
  new DomainException({
    code: ErrorCode.EMAIL_HAS_ACCOUNT,
    message:
      'Já existe uma conta com este e-mail. Entre com ela para aceitar o convite.',
  });
