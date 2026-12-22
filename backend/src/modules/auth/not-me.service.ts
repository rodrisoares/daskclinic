import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { runAsSystem, runAsUser } from '../../common/context/request-context';
import { sha256 } from '../../common/crypto/sha256';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { PrismaService } from '../../prisma/prisma.service';
import { type AuditedPerson, AuditService } from '../audit/audit.service';
import type { ClientInfo } from './auth-types';
import { RESET_TTL_MS } from './password.service';

/** O que a pessoa não reconheceu: um acesso ou a troca do e-mail. */
export interface UnknownAccess {
  kind: 'device' | 'email';
  browser: string | null;
  os: string | null;
  ip: string | null;
  createdAt: Date;
  /** Só na troca de e-mail: o que volta a valer e o que deixa de valer. */
  oldEmail: string | null;
  newEmail: string | null;
}

interface Found {
  user: AuditedPerson;
  access: UnknownAccess;
  /** Gasta o link e desfaz o que for dele. `false`: já foi usado. */
  use: (tx: Prisma.TransactionClient, now: Date) => Promise<boolean>;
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async preview(token: string): Promise<UnknownAccess> {
    return (await this.findByToken(token)).access;
  }

  /**
   * Encerra todas as sessões, bloqueia a senha e devolve o token para criar
   * outra. Na troca de e-mail, volta também o antigo.
   */
  async confirm(
    token: string,
    client: ClientInfo,
  ): Promise<{ resetToken: string }> {
    const { user, access, use } = await this.findByToken(token);
    const userId = user.id;
    const now = new Date();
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
          notMeExpiresAt: { gt: new Date() },
          user: { isActive: true },
        },
        include: { user: { select: USER_SELECT } },
      }),
    );
    if (!change?.confirmedAt) return null;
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
}

const linkInvalid = () =>
  new DomainException({
    code: ErrorCode.NOT_ME_LINK_INVALID,
    message: 'Este link não vale mais.',
  });
