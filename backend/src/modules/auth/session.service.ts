import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PendingStep } from '../../common/access/access.decorators';
import {
  runAsClinic,
  runAsSystem,
  runAsUser,
} from '../../common/context/request-context';
import { sha256 } from '../../common/crypto/sha256';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { parseUserAgent } from '../../common/utils/user-agent';
import { PrismaService } from '../../prisma/prisma.service';
import { permissionsOf } from '../permissions/permissions';
import type { SessionTokens } from './auth-cookies';
import { sessionEnded } from './auth-messages';
import type { AuthSession, ClientInfo } from './auth-types';
import {
  ACCESS_TTL_SECONDS,
  type TokenClaims,
  TokenService,
} from './token.service';

/** "Manter conectado": 7 dias, contados do último uso. */
export const PERSISTENT_TTL_SECONDS = 7 * 24 * 60 * 60;
/** Sem "manter conectado": 12 horas sem uso. */
export const IDLE_TTL_SECONDS = 12 * 60 * 60;
/**
 * Duas abas podem renovar juntas: por este tempo, o token anterior é tratado
 * como corrida entre elas. Depois, é um token copiado.
 */
export const ROTATION_GRACE_MS = 30_000;
/** O último uso é gravado no máximo uma vez por minuto. */
const ACTIVITY_EVERY_MS = 60_000;

/** O que o guard lê de cada sessão. */
const SESSION_SELECT = {
  id: true,
  userId: true,
  persistent: true,
  activeClinicId: true,
  expiresAt: true,
  lastActivityAt: true,
  revokedAt: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      platformRole: true,
      isActive: true,
      mustChangePassword: true,
      tempPasswordExpiresAt: true,
      tempPasswordSetBy: { select: { name: true } },
      twoFactor: { select: { enabledAt: true } },
      memberships: {
        where: { isActive: true },
        orderBy: { clinic: { name: 'asc' } },
        select: {
          id: true,
          role: true,
          isHolder: true,
          alsoAttends: true,
          lastAccessAt: true,
          clinic: {
            select: { id: true, name: true, slug: true, timezone: true },
          },
        },
      },
    },
  },
} as const;

export interface SessionListItem {
  id: string;
  current: boolean;
  browser: string | null;
  os: string | null;
  device: string | null;
  ip: string | null;
  createdAt: Date;
  lastActivityAt: Date;
}

const ttlOf = (persistent: boolean) =>
  persistent ? PERSISTENT_TTL_SECONDS : IDLE_TTL_SECONDS;
const inSeconds = (seconds: number) => new Date(Date.now() + seconds * 1000);

/** As sessões: abrir, ler a cada pedido, renovar, listar e encerrar. */
@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
  ) {}

  /** Abre a sessão de quem já provou quem é. */
  async open(
    userId: string,
    persistent: boolean,
    client: ClientInfo,
  ): Promise<{ sessionId: string; tokens: SessionTokens }> {
    const claims: TokenClaims = { userId, sessionId: randomUUID() };
    const tokens = this.issue(claims, persistent);
    const now = new Date();
    await runAsUser(userId, () =>
      this.prisma.$transaction(async (tx) => {
        await tx.session.create({
          data: {
            id: claims.sessionId,
            userId,
            tokenHash: sha256(tokens.refreshToken),
            persistent,
            expiresAt: inSeconds(ttlOf(persistent)),
            lastActivityAt: now,
            ip: client.ip.slice(0, 64),
            userAgent: client.userAgent.slice(0, 400),
            ...parseUserAgent(client.userAgent),
          },
          select: { id: true },
        });
        await tx.user.update({
          where: { id: userId },
          data: { lastLoginAt: now, lastSeenAt: now },
          select: { id: true },
        });
      }),
    );
    return { sessionId: claims.sessionId, tokens };
  }

  /**
   * Quem é o dono do token de acesso, agora. Lê o banco a cada pedido: uma
   * conta ou um vínculo desativado perde o acesso na hora.
   */
  async load(claims: TokenClaims): Promise<AuthSession> {
    const row = await runAsSystem(() =>
      this.prisma.session.findUnique({
        where: { id: claims.sessionId },
        select: SESSION_SELECT,
      }),
    );
    const now = Date.now();
    if (
      !row ||
      row.userId !== claims.userId ||
      row.revokedAt ||
      row.expiresAt.getTime() <= now ||
      !row.user.isActive ||
      (!row.user.platformRole && row.user.memberships.length === 0)
    ) {
      throw sessionEnded();
    }
    if (now - row.lastActivityAt.getTime() >= ACTIVITY_EVERY_MS) {
      await this.touch(row.id, row.userId, row.persistent);
    }

    const { memberships, twoFactor, isActive, mustChangePassword, ...user } =
      row.user;
    const active =
      memberships.find(({ clinic }) => clinic.id === row.activeClinicId) ??
      (memberships.length === 1 ? memberships[0] : null);
    const twoFactorEnabled = Boolean(twoFactor?.enabledAt);
    let pending: PendingStep | null = null;
    if (mustChangePassword) pending = 'CHANGE_PASSWORD';
    else if (user.platformRole && !twoFactorEnabled) {
      pending = 'SETUP_TWO_FACTOR';
    } else if (memberships.length > 0 && !active) pending = 'CHOOSE_CLINIC';
    return {
      sessionId: row.id,
      user,
      twoFactorEnabled,
      memberships,
      active,
      permissions: active && permissionsOf(active),
      pending,
    };
  }

  private async touch(
    sessionId: string,
    userId: string,
    persistent: boolean,
  ): Promise<void> {
    const now = new Date();
    await runAsUser(userId, () =>
      this.prisma.$transaction([
        this.prisma.session.updateMany({
          where: { id: sessionId, revokedAt: null },
          data: {
            lastActivityAt: now,
            expiresAt: inSeconds(ttlOf(persistent)),
          },
        }),
        this.prisma.user.updateMany({
          where: { id: userId },
          data: { lastSeenAt: now },
        }),
      ]),
    );
  }

  /**
   * Troca os dois tokens. Cada token de renovação vale uma vez: usar um já
   * trocado, fora da folga, é sinal de cópia, e encerra todas as sessões da
   * pessoa.
   */
  async refresh(refreshToken: string | undefined): Promise<SessionTokens> {
    const claims = this.tokens.verify('refresh', refreshToken);
    if (!claims || !refreshToken) throw sessionEnded();
    const { sessionId, userId } = claims;
    const hash = sha256(refreshToken);
    const session = await runAsUser(userId, () =>
      this.prisma.session.findUnique({ where: { id: sessionId } }),
    );
    if (
      !session ||
      session.revokedAt ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      throw sessionEnded();
    }
    // Confere a conta e os vínculos, como em qualquer pedido.
    await this.load(claims);

    const tokens = this.issue(claims, session.persistent);
    const now = new Date();
    const { count } = await runAsUser(userId, () =>
      this.prisma.session.updateMany({
        where: { id: sessionId, tokenHash: hash, revokedAt: null },
        data: {
          tokenHash: sha256(tokens.refreshToken),
          previousTokenHash: hash,
          rotatedAt: now,
          lastActivityAt: now,
          expiresAt: inSeconds(ttlOf(session.persistent)),
        },
      }),
    );
    if (count === 1) return tokens;

    const current = await runAsUser(userId, () =>
      this.prisma.session.findUnique({ where: { id: sessionId } }),
    );
    if (!current || current.revokedAt) throw sessionEnded();
    if (
      current.previousTokenHash === hash &&
      current.rotatedAt &&
      Date.now() - current.rotatedAt.getTime() <= ROTATION_GRACE_MS
    ) {
      throw new DomainException({
        code: ErrorCode.REFRESH_ROTATED,
        message: 'A sessão acabou de ser renovada em outra aba.',
      });
    }
    await this.revokeAll(userId, 'token_reuse');
    throw sessionEnded();
  }

  /**
   * Encerra a sessão de quem clicou em "Sair", mesmo com o token de acesso
   * vencido.
   */
  async logout(accessToken?: string, refreshToken?: string): Promise<void> {
    const options = { ignoreExpiration: true };
    const claims =
      this.tokens.verify('refresh', refreshToken, options) ??
      this.tokens.verify('access', accessToken, options);
    if (claims) await this.revoke(claims.userId, claims.sessionId, 'logout');
  }

  async list(auth: AuthSession): Promise<SessionListItem[]> {
    const rows = await runAsUser(auth.user.id, () =>
      this.prisma.session.findMany({
        where: {
          userId: auth.user.id,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { lastActivityAt: 'desc' },
        select: {
          id: true,
          browser: true,
          os: true,
          device: true,
          ip: true,
          createdAt: true,
          lastActivityAt: true,
        },
      }),
    );
    return rows.map((row) => ({ ...row, current: row.id === auth.sessionId }));
  }

  /** Encerra uma sessão da pessoa. Diz se havia uma aberta com este id. */
  async revoke(
    userId: string,
    sessionId: string,
    reason: string,
  ): Promise<boolean> {
    const { count } = await runAsUser(userId, () =>
      this.prisma.session.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: reason },
      }),
    );
    return count > 0;
  }

  /** Encerra todas as sessões da pessoa, menos a que ficar de fora. */
  async revokeAll(
    userId: string,
    reason: string,
    exceptSessionId?: string,
  ): Promise<number> {
    const { count } = await runAsUser(userId, () =>
      this.prisma.session.updateMany({
        where: {
          userId,
          revokedAt: null,
          ...(exceptSessionId && { id: { not: exceptSessionId } }),
        },
        data: { revokedAt: new Date(), revokedReason: reason },
      }),
    );
    return count;
  }

  /** Escolhe ou troca a clínica em uso nesta sessão. */
  async selectClinic(auth: AuthSession, clinicId: string): Promise<void> {
    const membership = auth.memberships.find(
      ({ clinic }) => clinic.id === clinicId,
    );
    if (!membership) {
      throw new DomainException({
        code: ErrorCode.FORBIDDEN,
        message: 'Você não tem acesso a esta clínica.',
      });
    }
    await runAsUser(auth.user.id, () =>
      this.prisma.session.updateMany({
        where: { id: auth.sessionId, revokedAt: null },
        data: { activeClinicId: clinicId },
      }),
    );
    await this.noteClinicAccess(clinicId, membership.id);
  }

  /** O "último acesso" da pessoa na clínica. */
  async noteClinicAccess(clinicId: string, memberId: string): Promise<void> {
    await runAsClinic(clinicId, () =>
      this.prisma.clinicMember.updateMany({
        where: { id: memberId, clinicId },
        data: { lastAccessAt: new Date() },
      }),
    );
  }

  private issue(claims: TokenClaims, persistent: boolean): SessionTokens {
    return {
      accessToken: this.tokens.sign('access', claims, ACCESS_TTL_SECONDS),
      refreshToken: this.tokens.sign('refresh', claims, ttlOf(persistent)),
      ...(persistent && { maxAgeSeconds: PERSISTENT_TTL_SECONDS }),
    };
  }
}
