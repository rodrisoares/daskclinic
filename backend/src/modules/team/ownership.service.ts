import { Injectable, Logger } from '@nestjs/common';
import type { OwnershipTransfer, Prisma } from '@prisma/client';
import { runAsClinic, runAsSystem } from '../../common/context/request-context';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { inBackground } from '../../common/utils/in-background';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuditAction } from '../audit/audit-actions';
import { AuditService } from '../audit/audit.service';
import { type PersonPhoto, personPhoto } from '../auth/account/person-photo';
import {
  type AuthSession,
  type ClientInfo,
  hidesValues,
} from '../auth/auth-types';
import { ConfirmationService } from '../auth/confirmation.service';
import { SecurityNotifier } from '../auth/security-notifier';
import { SendLimiter } from '../auth/send-limiter';
import { OWNERSHIP_LINK } from '../notifications/notification-types';
import { NotificationsService } from '../notifications/notifications.service';
import { syncAgendaProfile } from '../professionals/agenda-profile';
import { closeOwnershipRequest } from './ownership-request';
import {
  ownershipCanceledText,
  ownershipEmail,
  ownershipTexts,
} from './ownership-texts';
import { lockSeats, monthlyCents } from './seats';
import { activeMembership } from './team-access';
import type { RequestOwnershipDto } from './team.dto';
import { isUniqueViolation } from './team.service';

export const MAX_REQUESTS_PER_HOUR = 3;

export interface OwnershipView {
  holder: {
    name: string;
    photo: PersonPhoto | null;
    isMe: boolean;
    alsoAttends: boolean;
    /** `null`: desde a criação da clínica. */
    since: Date | null;
  };
  /** Os outros donos ativos. Só para quem é titular. */
  owners: {
    id: string;
    name: string;
    email: string;
    photo: PersonPhoto | null;
    alsoAttends: boolean;
    twoFactorEnabled: boolean;
  }[];
  /** O pedido aberto, para os dois lados dele. */
  request: {
    id: string;
    direction: 'sent' | 'received';
    /** Quem está do outro lado. */
    name: string;
    email: string;
    createdAt: Date;
  } | null;
  /** Para quem passou a titularidade, até a próxima transferência. */
  passedTo: { name: string; at: Date } | null;
  /** Sem o valor para o atendente, no acesso de suporte. */
  plan: {
    monthlyCents: number | null;
    cycle: 'MONTHLY' | 'SEMIANNUAL' | 'ANNUAL';
  };
}

type Answer = 'accepted' | 'declined';

/** O pedido de titularidade, de quem é titular para outro dono. */
@Injectable()
export class OwnershipService {
  private readonly logger = new Logger(OwnershipService.name);
  private readonly limiter = new SendLimiter(MAX_REQUESTS_PER_HOUR);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly confirmation: ConfirmationService,
    private readonly notifier: SecurityNotifier,
    private readonly notifications: NotificationsService,
  ) {}

  async view(auth: AuthSession): Promise<OwnershipView> {
    const clinicId = activeMembership(auth).clinic.id;
    const me = auth.user.id;
    const [owners, { open, last, subscription }] = await Promise.all([
      this.owners(clinicId),
      runAsClinic(clinicId, async () => ({
        open: await this.prisma.ownershipTransfer.findFirst({
          where: { clinicId, status: 'PENDING' },
        }),
        last: await this.prisma.ownershipTransfer.findFirst({
          where: { clinicId, status: 'ACCEPTED' },
          orderBy: { respondedAt: 'desc' },
        }),
        subscription: await this.prisma.subscription.findUniqueOrThrow({
          where: { clinicId },
          select: { seats: true, cycle: true, priceTable: true },
        }),
      })),
    ]);
    const holder = owners.find(({ isHolder }) => isHolder);
    if (!holder) throw new Error(`A clínica ${clinicId} está sem titular.`);
    const { seats, cycle, priceTable } = subscription;
    const isHolder = holder.userId === me;
    const other =
      open &&
      owners.find(
        ({ userId }) =>
          (open.fromUserId === me && userId === open.toUserId) ||
          (open.toUserId === me && userId === open.fromUserId),
      );
    return {
      holder: {
        name: holder.name,
        photo: holder.photo,
        isMe: isHolder,
        alsoAttends: holder.alsoAttends,
        since: last?.respondedAt ?? null,
      },
      owners: isHolder
        ? owners
            .filter((owner) => owner !== holder)
            .map(({ id, name, email, photo, alsoAttends, ...owner }) => ({
              ...{ id, name, email, photo, alsoAttends },
              twoFactorEnabled: owner.twoFactorEnabled,
            }))
        : [],
      request:
        open && other
          ? {
              id: open.id,
              direction: open.toUserId === me ? 'received' : 'sent',
              name: other.name,
              email: other.email,
              createdAt: open.createdAt,
            }
          : null,
      passedTo:
        last?.respondedAt && last.fromUserId === me && !isHolder
          ? { name: holder.name, at: last.respondedAt }
          : null,
      plan: {
        monthlyCents: hidesValues(auth)
          ? null
          : monthlyCents(priceTable, cycle, seats),
        cycle,
      },
    };
  }

  async request(
    auth: AuthSession,
    { memberId, password }: RequestOwnershipDto,
    client: ClientInfo,
  ): Promise<OwnershipView> {
    const { clinic } = activeMembership(auth);
    const clinicId = clinic.id;
    const to = (await this.owners(clinicId)).find(({ id }) => id === memberId);
    if (!to || to.isHolder) throw ownersChanged();
    await this.confirmation.confirmPassword(auth, password, client);
    const limitKey = `${clinicId}:${to.userId}`;
    this.checkLimit(limitKey);
    try {
      await this.inClinic(clinicId, async (tx) => {
        await this.assertHolder(tx, clinicId, auth.user.id);
        const stillOwner = await tx.clinicMember.count({
          where: { id: memberId, clinicId, role: 'OWNER', isActive: true },
        });
        if (stillOwner === 0) throw ownersChanged();
        const { id } = await tx.ownershipTransfer.create({
          data: { clinicId, fromUserId: auth.user.id, toUserId: to.userId },
        });
        await this.record(tx, auth, client, 'ownership.requested', {
          id,
          toUserId: to.userId,
        });
      });
    } catch (err: unknown) {
      if (!isUniqueViolation(err)) throw err;
      throw new DomainException({
        code: ErrorCode.CONFLICT,
        message: 'Já há um pedido de titularidade aberto.',
      });
    }
    this.limiter.count(limitKey);
    this.tell(
      clinicId,
      to,
      'requested',
      ownershipTexts.requested(auth.user.name, clinic.name),
    );
    return this.view(auth);
  }

  async cancel(
    auth: AuthSession,
    id: string,
    client: ClientInfo,
  ): Promise<OwnershipView> {
    const { clinic } = activeMembership(auth);
    const request = await this.find(clinic.id, id, {
      fromUserId: auth.user.id,
    });
    await this.close(auth, request, 'canceled', client);
    this.ring(
      clinic.id,
      request.toUserId,
      'canceled',
      ownershipCanceledText(auth.user.name, clinic.name),
    );
    return this.view(auth);
  }

  /** Quem aceita vira titular na hora. Quem passou continua como dono. */
  async accept(
    auth: AuthSession,
    id: string,
    password: string,
    client: ClientInfo,
  ): Promise<OwnershipView> {
    const clinicId = activeMembership(auth).clinic.id;
    const request = await this.find(clinicId, id, { toUserId: auth.user.id });
    await this.confirmation.confirmPassword(auth, password, client);
    await this.close(auth, request, 'accepted', client, async (tx) => {
      // O banco aceita um titular por clínica: um sai antes de o outro entrar.
      const change = async (userId: string, isHolder: boolean) => {
        const { count } = await tx.clinicMember.updateMany({
          where: {
            ...{ clinicId, userId, role: 'OWNER', isActive: true },
            isHolder: !isHolder,
          },
          data: { isHolder },
        });
        if (count === 0) throw ownersChanged();
        await syncAgendaProfile(tx, clinicId, { userId });
      };
      await change(request.fromUserId, false);
      await change(request.toUserId, true);
    });
    this.answer(auth, request, 'accepted');
    // A sessão deste pedido é de antes: o papel novo vem do banco.
    return this.view(auth);
  }

  async decline(
    auth: AuthSession,
    id: string,
    client: ClientInfo,
  ): Promise<OwnershipView> {
    const clinicId = activeMembership(auth).clinic.id;
    const request = await this.find(clinicId, id, { toUserId: auth.user.id });
    await this.close(auth, request, 'declined', client);
    this.answer(auth, request, 'declined');
    return this.view(auth);
  }

  private answer(
    auth: AuthSession,
    { clinicId, fromUserId }: OwnershipTransfer,
    answer: Answer,
  ): void {
    const clinicName = activeMembership(auth).clinic.name;
    inBackground(this.logger, 'resposta da titularidade', async () => {
      const from = (await this.owners(clinicId)).find(
        ({ userId }) => userId === fromUserId,
      );
      if (!from) return;
      this.tell(
        clinicId,
        from,
        answer,
        ownershipTexts[answer](auth.user.name, clinicName),
      );
    });
  }

  private async find(
    clinicId: string,
    id: string,
    side: { fromUserId: string } | { toUserId: string },
  ): Promise<OwnershipTransfer> {
    const request = await runAsClinic(clinicId, () =>
      this.prisma.ownershipTransfer.findFirst({
        where: { id, clinicId, status: 'PENDING', ...side },
      }),
    );
    if (!request) throw requestClosed();
    return request;
  }

  private close(
    auth: AuthSession,
    request: OwnershipTransfer,
    how: Answer | 'canceled',
    client: ClientInfo,
    work: (tx: Prisma.TransactionClient) => Promise<void> = () =>
      Promise.resolve(),
  ): Promise<void> {
    const status = (
      {
        accepted: 'ACCEPTED',
        declined: 'DECLINED',
        canceled: 'CANCELED',
      } as const
    )[how];
    return this.inClinic(request.clinicId, async (tx) => {
      if (!(await closeOwnershipRequest(tx, request, status))) {
        throw requestClosed();
      }
      await work(tx);
      await this.record(tx, auth, client, `ownership.${how}`, request);
    });
  }

  /** Uma mudança por vez na equipe da clínica, como nas vagas. */
  private inClinic<T>(
    clinicId: string,
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return runAsClinic(clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        await lockSeats(tx, clinicId);
        return work(tx);
      }),
    );
  }

  private async assertHolder(
    tx: Prisma.TransactionClient,
    clinicId: string,
    userId: string,
  ): Promise<void> {
    const count = await tx.clinicMember.count({
      where: { clinicId, userId, isHolder: true },
    });
    if (count === 0) throw ownersChanged();
  }

  /** O 2FA é da conta: só o sistema o lê. */
  private async owners(clinicId: string) {
    const rows = await runAsSystem(() =>
      this.prisma.clinicMember.findMany({
        where: { clinicId, role: 'OWNER', isActive: true },
        orderBy: { joinedAt: 'asc' },
        select: {
          id: true,
          userId: true,
          isHolder: true,
          alsoAttends: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              photoVersion: true,
              twoFactor: { select: { enabledAt: true } },
            },
          },
        },
      }),
    );
    return rows.map(({ user, ...member }) => ({
      ...member,
      name: user.name,
      email: user.email,
      photo: personPhoto(user),
      twoFactorEnabled: Boolean(user.twoFactor?.enabledAt),
    }));
  }

  private checkLimit(key: string): void {
    const retryInSeconds = this.limiter.waitFor(key);
    if (retryInSeconds === 0) return;
    throw new DomainException({
      code: ErrorCode.RATE_LIMITED,
      message:
        this.limiter.fullFor(key) === null
          ? 'Esta pessoa acabou de receber um pedido. Espere um pouco para mandar outro.'
          : 'Esta pessoa já recebeu 3 pedidos na última hora. Espere para mandar outro.',
      details: { retryInSeconds },
    });
  }

  private tell(
    clinicId: string,
    { userId, email }: { userId: string; email: string },
    kind: string,
    text: ReturnType<(typeof ownershipTexts)['requested']>,
  ): void {
    this.notifier.send(ownershipEmail(email, text));
    this.ring(clinicId, userId, kind, text);
  }

  private ring(
    clinicId: string,
    userId: string,
    kind: string,
    { title, body }: { title: string; body: string },
  ): void {
    inBackground(this.logger, 'aviso da titularidade', () =>
      this.notifications.send(userId, [
        {
          clinicId,
          kind: `team.ownership_${kind}`,
          category: 'team',
          ...{ title, body },
          link: OWNERSHIP_LINK,
          screen: 'Transferir a titularidade',
        },
      ]),
    );
  }

  private record(
    tx: Prisma.TransactionClient,
    auth: AuthSession,
    client: ClientInfo,
    action: AuditAction,
    { id, toUserId }: { id: string; toUserId: string },
  ): Promise<void> {
    return this.audit.record(
      tx,
      { clinicIds: [activeMembership(auth).clinic.id], platform: false },
      {
        ...{ action, client, actorId: auth.user.id },
        entity: { type: 'OwnershipTransfer', id },
        details: { toUserId },
      },
    );
  }
}

const requestClosed = () =>
  new DomainException({
    code: ErrorCode.CONFLICT,
    message: 'Este pedido não está mais aberto.',
  });

const ownersChanged = () =>
  new DomainException({
    code: ErrorCode.CONFLICT,
    message: 'Os donos da clínica mudaram. Confira a tela e tente de novo.',
  });
