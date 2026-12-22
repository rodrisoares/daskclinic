import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { runAsSystem, runAsUser } from '../../common/context/request-context';
import { sha256 } from '../../common/crypto/sha256';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { ClientInfo } from './auth-types';
import { RESET_TTL_MS } from './password.service';

/** O acesso que a pessoa não reconheceu. */
export interface UnknownAccess {
  browser: string | null;
  os: string | null;
  ip: string | null;
  createdAt: Date;
}

/**
 * O "não fui eu" do e-mail de aparelho novo. Abrir o link só mostra o acesso:
 * um leitor de e-mails que visita os links não encerra nada.
 */
@Injectable()
export class NotMeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async preview(token: string): Promise<UnknownAccess> {
    const { browser, os, ip, createdAt } = await this.findByToken(token);
    return { browser, os, ip, createdAt };
  }

  /**
   * Encerra todas as sessões, bloqueia a senha e devolve o token para criar
   * outra. Os demais links "não fui eu" da conta deixam de valer.
   */
  async confirm(
    token: string,
    client: ClientInfo,
  ): Promise<{ resetToken: string }> {
    const { user } = await this.findByToken(token);
    const userId = user.id;
    const now = new Date();
    const resetToken = randomBytes(32).toString('base64url');
    await runAsUser(userId, () =>
      this.prisma.$transaction(async (tx) => {
        const used = await tx.session.updateMany({
          // Com o hash no filtro, dois cliques juntos valem um só.
          where: { userId, notMeTokenHash: sha256(token) },
          data: { notMeTokenHash: null, notMeExpiresAt: null },
        });
        if (used.count === 0) throw linkInvalid();
        await tx.session.updateMany({
          where: { userId, notMeTokenHash: { not: null } },
          data: { notMeTokenHash: null, notMeExpiresAt: null },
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
          action: 'access.not_recognized',
          by: 'person',
          details: { sessions },
          client,
        });
      }),
    );
    return { resetToken };
  }

  private async findByToken(token: string) {
    const session = await runAsSystem(() =>
      this.prisma.session.findFirst({
        where: {
          notMeTokenHash: sha256(token),
          notMeExpiresAt: { gt: new Date() },
          user: { isActive: true },
        },
        select: {
          browser: true,
          os: true,
          ip: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              platformRole: true,
              memberships: {
                where: { isActive: true },
                select: { clinic: { select: { id: true } } },
              },
            },
          },
        },
      }),
    );
    if (!session) throw linkInvalid();
    return session;
  }
}

const linkInvalid = () =>
  new DomainException({
    code: ErrorCode.NOT_ME_LINK_INVALID,
    message: 'Este link não vale mais.',
  });
