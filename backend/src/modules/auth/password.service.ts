import { Injectable, Logger } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { runAsSystem, runAsUser } from '../../common/context/request-context';
import { sha256 } from '../../common/crypto/sha256';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { inBackground } from '../../common/utils/in-background';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { FixedWindowCounter } from '../rate-limit/fixed-window';
import { invalidPassword } from './auth-messages';
import { accountPerson, type AuthSession, type ClientInfo } from './auth-types';
import { ConfirmationService } from './confirmation.service';
import { LoginAttemptsService } from './login-attempts.service';
import { PasswordHasher } from './password-hasher';
import { passwordResetEmail } from './security-emails';
import { SecurityNotifier } from './security-notifier';
import { SessionService } from './session.service';

export const RESET_TTL_MS = 60 * 60_000;
export const RESEND_WAIT_MS = 60_000;
export const MAX_REQUESTS_PER_HOUR = 3;

/** O que muda na conta sempre que ela ganha uma senha nova. */
const newPasswordData = (passwordHash: string) => ({
  passwordHash,
  passwordChangedAt: new Date(),
  mustChangePassword: false,
  tempPasswordExpiresAt: null,
  tempPasswordSetById: null,
  passwordResetTokenHash: null,
  passwordResetExpiresAt: null,
  passwordLockedAt: null,
});

interface PasswordChange {
  currentPassword: string;
  newPassword: string;
  signOutOthers: boolean;
}

/** Trocar a senha por dentro e criar outra pelo link do e-mail. */
@Injectable()
export class PasswordService {
  private readonly logger = new Logger(PasswordService.name);
  private readonly waits = new FixedWindowCounter();
  private readonly requests = new FixedWindowCounter();

  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly sessions: SessionService,
    private readonly confirmation: ConfirmationService,
    private readonly attempts: LoginAttemptsService,
    private readonly notifier: SecurityNotifier,
    private readonly audit: AuditService,
  ) {}

  /** Troca com a senha atual. As outras sessões acabam, se a pessoa pedir. */
  async change(
    auth: AuthSession,
    { currentPassword, newPassword, signOutOthers }: PasswordChange,
    client: ClientInfo,
  ): Promise<void> {
    const { id: userId, tempPasswordExpiresAt } = auth.user;
    if (
      auth.pending === 'CHANGE_PASSWORD' &&
      tempPasswordExpiresAt &&
      tempPasswordExpiresAt.getTime() <= Date.now()
    ) {
      throw new DomainException({
        code: ErrorCode.TEMP_PASSWORD_EXPIRED,
        message: 'A senha temporária venceu. Peça uma nova a quem a criou.',
        details: { expiredAt: tempPasswordExpiresAt.toISOString() },
      });
    }
    const { passwordHash } = await runAsUser(userId, () =>
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { passwordHash: true },
      }),
    );
    await this.confirmation.confirm(
      auth,
      client,
      () => this.hasher.matches(currentPassword, passwordHash),
      invalidPassword,
    );
    if (currentPassword === newPassword) {
      throw new DomainException({
        code: ErrorCode.PASSWORD_REUSED,
        message: 'A senha nova precisa ser diferente da atual.',
      });
    }
    const data = newPasswordData(await this.hasher.hash(newPassword));
    await runAsUser(userId, () =>
      this.prisma.$transaction(async (tx) => {
        // A senha pode ter mudado em outra aba enquanto o hash era feito.
        const { count } = await tx.user.updateMany({
          where: { id: userId, passwordHash },
          data,
        });
        if (count === 0) throw invalidPassword();
        await this.audit.recordAccount(tx, accountPerson(auth), {
          action: 'account.password_changed',
          by: 'person',
          details: { temporary: auth.pending === 'CHANGE_PASSWORD' },
          client,
        });
      }),
    );
    if (signOutOthers) {
      await this.sessions.revokeAll(userId, 'password_changed', {
        except: auth.sessionId,
      });
    }
    this.notifier.notify('password-changed', accountPerson(auth), client);
  }

  /**
   * Pede o link. A resposta é a mesma com ou sem conta: o limite conta o
   * e-mail digitado, e a busca e o envio acontecem depois de responder.
   */
  requestReset(email: string): {
    retryInSeconds: number;
    requestsLeft: number;
  } {
    const now = Date.now();
    const wait = this.waits.peek(email, now);
    const hour = this.requests.peek(email, now);
    const blockedUntil =
      hour && hour.count >= MAX_REQUESTS_PER_HOUR
        ? hour.resetAt
        : wait?.resetAt;
    if (blockedUntil) {
      throw new DomainException({
        code: ErrorCode.RATE_LIMITED,
        message:
          hour && hour.count >= MAX_REQUESTS_PER_HOUR
            ? 'Você já pediu 3 vezes na última hora. Espere para pedir de novo.'
            : 'Espere um pouco para pedir outro link.',
        details: { retryInSeconds: Math.ceil((blockedUntil - now) / 1000) },
      });
    }
    this.waits.hit(email, RESEND_WAIT_MS, now);
    const { count, resetAt } = this.requests.hit(email, 60 * 60_000, now);
    inBackground(this.logger, 'link de senha', () => this.sendLink(email));
    const requestsLeft = MAX_REQUESTS_PER_HOUR - count;
    return {
      // No último pedido da hora, a espera é até a hora acabar.
      retryInSeconds:
        requestsLeft > 0
          ? RESEND_WAIT_MS / 1000
          : Math.ceil((resetAt - now) / 1000),
      requestsLeft,
    };
  }

  /** A conta de um link que ainda vale. */
  async previewReset(token: string): Promise<{ email: string }> {
    const user = await this.findByToken(token);
    return { email: user.email };
  }

  /** Cria a senha pelo link, encerra todas as sessões e solta o bloqueio. */
  async reset(
    token: string,
    newPassword: string,
    client: ClientInfo,
  ): Promise<void> {
    const user = await this.findByToken(token);
    const data = newPasswordData(await this.hasher.hash(newPassword));
    await runAsUser(user.id, () =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.user.updateMany({
          // Com o hash no filtro, o link vale para um pedido só.
          where: { id: user.id, passwordResetTokenHash: sha256(token) },
          data: {
            ...data,
            // Quem abriu o link lê este e-mail.
            emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
          },
        });
        if (count === 0) throw linkInvalid();
        await this.audit.recordAccount(tx, user, {
          action: 'account.password_reset',
          by: 'person',
          client,
        });
      }),
    );
    await this.sessions.revokeAll(user.id, 'password_reset');
    this.attempts.clearAccount(user.email);
    this.notifier.notify('password-changed', user, client);
  }

  private async sendLink(email: string): Promise<void> {
    const user = await runAsSystem(() =>
      this.prisma.user.findUnique({
        where: { email },
        select: { id: true, isActive: true },
      }),
    );
    if (!user?.isActive) return;
    const token = randomBytes(32).toString('base64url');
    await runAsUser(user.id, () =>
      this.prisma.user.updateMany({
        where: { id: user.id },
        data: {
          passwordResetTokenHash: sha256(token),
          passwordResetExpiresAt: new Date(Date.now() + RESET_TTL_MS),
        },
      }),
    );
    this.notifier.send(passwordResetEmail(email, token));
  }

  private async findByToken(token: string) {
    const user = await runAsSystem(() =>
      this.prisma.user.findFirst({
        where: {
          passwordResetTokenHash: sha256(token),
          passwordResetExpiresAt: { gt: new Date() },
          isActive: true,
        },
        select: {
          id: true,
          email: true,
          emailVerifiedAt: true,
          platformRole: true,
          memberships: {
            where: { isActive: true },
            select: { clinic: { select: { id: true, timezone: true } } },
          },
        },
      }),
    );
    if (!user) throw linkInvalid();
    return user;
  }
}

const linkInvalid = () =>
  new DomainException({
    code: ErrorCode.RESET_LINK_INVALID,
    message: 'Este link não vale mais. Peça outro.',
  });
