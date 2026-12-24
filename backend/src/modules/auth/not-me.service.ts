import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { runAsSystem, runAsUser } from '../../common/context/request-context';
import { sha256 } from '../../common/crypto/sha256';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { inBackground } from '../../common/utils/in-background';
import { PrismaService } from '../../prisma/prisma.service';
import { type AuditedPerson, AuditService } from '../audit/audit.service';
import {
  platformClinicLink,
  TEAM_LINK,
} from '../notifications/notification-types';
import { NotificationsService } from '../notifications/notifications.service';
import { OPEN_EMAIL_CHANGE } from './account/email-change.service';
import type { ClientInfo } from './auth-types';
import { RESET_TTL_MS } from './password.service';

/** O que a pessoa não reconheceu: um acesso ou a troca do e-mail. */
export interface UnknownAccess {
  /** `email-request`: a clínica pediu a troca, e ela ainda não vale. */
  kind: 'device' | 'email' | 'email-request';
  browser: string | null;
  os: string | null;
  ip: string | null;
  createdAt: Date;
  /** Só na troca de e-mail: o que volta a valer e o que deixa de valer. */
  oldEmail: string | null;
  newEmail: string | null;
  /** Quem pediu a troca. Sem a clínica, foi o suporte. */
  requestedBy: { name: string; clinicName: string | null } | null;
}

interface Found {
  user: AuditedPerson;
  access: UnknownAccess;
  /** Gasta o link e desfaz o que for dele. `false`: já foi usado. */
  use: (tx: Prisma.TransactionClient, now: Date) => Promise<boolean>;
  /** Só na troca que ainda não vale: avisa quem a pediu. */
  onCanceled?: () => void;
  /** A clínica por onde o suporte a pediu. */
  supportClinicId?: string;
}

const USER_SELECT = {
  id: true,
  platformRole: true,
  memberships: {
    where: { isActive: true },
    select: { clinic: { select: { id: true } } },
  },
} as const;

const NO_LINK = { notMeTokenHash: null, notMeExpiresAt: null };

/**
 * O "não fui eu" dos e-mails de aparelho novo e de troca do e-mail. Abrir o
 * link só mostra o que houve: um leitor de e-mails que visita os links não
 * encerra nada.
 */
@Injectable()
export class NotMeService {
  private readonly logger = new Logger(NotMeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async preview(token: string): Promise<UnknownAccess> {
    return (await this.findByToken(token)).access;
  }

  /**
   * Encerra todas as sessões, bloqueia a senha e devolve o token para criar
   * outra. Na troca de e-mail, volta também o antigo. Uma troca que ainda não
   * vale só é cancelada: ninguém entrou na conta.
   */
  async confirm(
    token: string,
    client: ClientInfo,
  ): Promise<{ resetToken: string | null }> {
    const { user, access, use, onCanceled, supportClinicId } =
      await this.findByToken(token);
    const userId = user.id;
    const now = new Date();
    if (onCanceled) {
      await runAsUser(userId, () =>
        this.prisma.$transaction(async (tx) => {
          if (!(await use(tx, now))) throw linkInvalid();
          await this.audit.recordAccount(tx, user, {
            action: 'account.email_change_refused',
            by: 'person',
            client,
          });
          if (!supportClinicId) return;
          await this.audit.record(
            tx,
            { clinicIds: [], platform: true },
            {
              action: 'account.email_change_refused',
              actorId: userId,
              entity: { type: 'User', id: userId },
              client,
              onPlatform: { aboutClinic: supportClinicId },
            },
          );
        }),
      );
      onCanceled();
      return { resetToken: null };
    }
    const resetToken = randomBytes(32).toString('base64url');
    await runAsUser(userId, () =>
      this.prisma.$transaction(async (tx) => {
        if (!(await use(tx, now))) throw linkInvalid();
        await tx.session.updateMany({
          where: { userId, notMeTokenHash: { not: null } },
          data: NO_LINK,
        });
        const { count: sessions } = await tx.session.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: now, revokedReason: 'not_recognized' },
        });
        await tx.user.updateMany({
          where: { id: userId },
          data: {
            passwordLockedAt: now,
            passwordResetTokenHash: sha256(resetToken),
            passwordResetExpiresAt: new Date(now.getTime() + RESET_TTL_MS),
          },
        });
        await this.audit.recordAccount(tx, user, {
          action:
            access.kind === 'email'
              ? 'account.email_restored'
              : 'access.not_recognized',
          by: 'person',
          details: { sessions },
          client,
        });
      }),
    );
    return { resetToken };
  }

  private async findByToken(token: string): Promise<Found> {
    const notMeTokenHash = sha256(token);
    const found =
      (await this.findDevice(notMeTokenHash)) ??
      (await this.findEmailChange(notMeTokenHash));
    if (!found) throw linkInvalid();
    return found;
  }

  private async findDevice(notMeTokenHash: string): Promise<Found | null> {
    const session = await runAsSystem(() =>
      this.prisma.session.findFirst({
        where: {
          notMeTokenHash,
          notMeExpiresAt: { gt: new Date() },
          user: { isActive: true },
        },
        select: {
          browser: true,
          os: true,
          ip: true,
          createdAt: true,
          user: { select: USER_SELECT },
        },
      }),
    );
    if (!session) return null;
    const { user, browser, os, ip, createdAt } = session;
    return {
      user,
      access: {
        ...{ kind: 'device', browser, os, ip, createdAt },
        oldEmail: null,
        newEmail: null,
        requestedBy: null,
      },
      use: async (tx) => {
        // Com o hash no filtro, dois cliques juntos valem um só.
        const { count } = await tx.session.updateMany({
          where: { userId: user.id, notMeTokenHash },
          data: NO_LINK,
        });
        return count > 0;
      },
    };
  }

  private async findEmailChange(notMeTokenHash: string): Promise<Found | null> {
    const change = await runAsSystem(() =>
      this.prisma.emailChangeRequest.findFirst({
        where: {
          notMeTokenHash,
          // O link de uma troca que ainda espera o código vale enquanto ela
          // estiver aberta.
          OR: [
            { notMeExpiresAt: { gt: new Date() } },
            { notMeExpiresAt: null, ...OPEN_EMAIL_CHANGE },
          ],
          user: { isActive: true },
        },
        include: {
          user: { select: { ...USER_SELECT, name: true } },
          requestedBy: { select: { id: true, name: true } },
          requestedClinic: { select: { id: true, name: true } },
        },
      }),
    );
    if (!change) return null;
    if (!change.confirmedAt) return this.pendingChange(change);
    const { id, user, confirmedAt, previousEmail } = change;
    return {
      user,
      access: {
        kind: 'email',
        browser: change.confirmedBrowser,
        os: change.confirmedOs,
        ip: change.confirmedIp,
        createdAt: confirmedAt,
        oldEmail: previousEmail,
        newEmail: change.newEmail,
        requestedBy: null,
      },
      use: async (tx, now) => {
        const { count } = await tx.emailChangeRequest.updateMany({
          where: { id, notMeTokenHash },
          data: { ...NO_LINK, undoneAt: now },
        });
        if (count === 0) return false;
        // As trocas feitas depois desta caem junto. O link de uma anterior
        // continua: quem invadiu não pode gastar o de quem é a conta.
        await tx.emailChangeRequest.updateMany({
          where: { userId: user.id, confirmedAt: { gt: confirmedAt } },
          data: NO_LINK,
        });
        await tx.emailChangeRequest.updateMany({
          where: { userId: user.id, confirmedAt: null, canceledAt: null },
          data: { canceledAt: now },
        });
        await tx.user.updateMany({
          where: { id: user.id },
          data: { email: previousEmail },
        });
        return true;
      },
    };
  }

  private pendingChange(change: PendingChange): Found {
    const { id, user, requestedBy, requestedClinic } = change;
    const bySupport = Boolean(change.confirmTokenHash);
    return {
      user,
      supportClinicId: bySupport ? requestedClinic?.id : undefined,
      access: {
        ...{ kind: 'email-request', browser: null, os: null, ip: null },
        createdAt: change.createdAt,
        oldEmail: change.previousEmail,
        newEmail: change.newEmail,
        requestedBy: bySupport
          ? { name: 'A equipe da DaskClinic', clinicName: null }
          : requestedBy &&
            requestedClinic && {
              name: requestedBy.name,
              clinicName: requestedClinic.name,
            },
      },
      use: async (tx, now) => {
        const { count } = await tx.emailChangeRequest.updateMany({
          where: { id, ...OPEN_EMAIL_CHANGE },
          data: { ...NO_LINK, canceledAt: now },
        });
        return count > 0;
      },
      onCanceled: () => {
        if (!requestedBy || !requestedClinic) return;
        inBackground(this.logger, 'aviso de troca recusada', () =>
          this.notifications.send(requestedBy.id, [
            {
              ...(bySupport
                ? {
                    clinicId: null,
                    category: 'clinics' as const,
                    link: platformClinicLink(requestedClinic.id),
                    screen: 'Clínicas',
                  }
                : {
                    clinicId: requestedClinic.id,
                    category: 'team' as const,
                    link: TEAM_LINK,
                    screen: 'Usuários',
                  }),
              kind: 'team.email_change_refused',
              title: 'Troca de e-mail cancelada',
              body: `${user.name} não reconheceu a troca de e-mail, e ela foi cancelada.`,
            },
          ]),
        );
      },
    };
  }
}

interface PendingChange {
  id: string;
  createdAt: Date;
  previousEmail: string;
  newEmail: string;
  confirmTokenHash: string | null;
  user: AuditedPerson & { name: string };
  requestedBy: { id: string; name: string } | null;
  requestedClinic: { id: string; name: string } | null;
}

const linkInvalid = () =>
  new DomainException({
    code: ErrorCode.NOT_ME_LINK_INVALID,
    message: 'Este link não vale mais.',
  });
