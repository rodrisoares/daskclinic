import { Injectable } from '@nestjs/common';
import { type EmailChangeRequest, Prisma } from '@prisma/client';
import { createHmac, randomBytes, randomInt, randomUUID } from 'node:crypto';
import {
  runAsSystem,
  runAsUser,
} from '../../../common/context/request-context';
import { safeEqual, sha256 } from '../../../common/crypto/sha256';
import { DomainException } from '../../../common/errors/domain.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import { parseUserAgent } from '../../../common/utils/user-agent';
import { authConfig } from '../../../config/auth-config';
import { PrismaService } from '../../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { FixedWindowCounter } from '../../rate-limit/fixed-window';
import { invalidPassword } from '../auth-messages';
import {
  accountPerson,
  type AuthSession,
  type ClientInfo,
} from '../auth-types';
import { ConfirmationService } from '../confirmation.service';
import { PasswordHasher } from '../password-hasher';
import { emailChangeCodeEmail, emailInUseEmail } from '../security-emails';
import { SecurityNotifier } from '../security-notifier';
import { NOT_ME_TTL_MS, SessionService } from '../session.service';

export const CODE_TTL_MS = 15 * 60_000;
export const CODE_MAX_ATTEMPTS = 5;
export const RESEND_WAIT_MS = 60_000;
export const MAX_SENDS_PER_HOUR = 3;
const HOUR_MS = 60 * 60_000;

/** A troca que espera o código, como o front a mostra. */
export interface PendingEmailChange {
  newEmail: string;
  expiresAt: Date;
  /** Com 0, este código não vale mais: falta pedir outro. */
  attemptsLeft: number;
  /** Com 0, já dá para pedir outro código. */
  resendInSeconds: number;
  /** Quantos códigos ainda cabem nesta hora. */
  sendsLeft: number;
}

const OPEN = { confirmedAt: null, canceledAt: null } as const;

const hashCode = (requestId: string, code: string) =>
  createHmac('sha256', authConfig().twoFactorKey)
    .update(`email-change:${requestId}:${code}`)
    .digest('hex');
const newCode = () => String(randomInt(1_000_000)).padStart(6, '0');

/**
 * A troca do e-mail de acesso. O novo só vale depois do código mandado a ele,
 * e até lá a pessoa entra com o antigo.
 */
@Injectable()
export class EmailChangeService {
  private readonly waits = new FixedWindowCounter();
  private readonly sends = new FixedWindowCounter();

  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly confirmation: ConfirmationService,
    private readonly sessions: SessionService,
    private readonly notifier: SecurityNotifier,
    private readonly audit: AuditService,
  ) {}

  async pending({ user }: AuthSession): Promise<PendingEmailChange | null> {
    const open = await this.findOpen(user.id);
    return open && this.view(open);
  }

  /** Começa a troca. Outra que estivesse aberta deixa de valer. */
  async start(
    auth: AuthSession,
    newEmail: string,
    password: string,
    client: ClientInfo,
  ): Promise<PendingEmailChange> {
    const userId = auth.user.id;
    this.checkSendLimit(userId);
    const { passwordHash } = await runAsUser(userId, () =>
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { passwordHash: true },
      }),
    );
    await this.confirmation.confirm(
      auth,
      client,
      () => this.hasher.matches(password, passwordHash),
      invalidPassword,
    );
    if (newEmail === auth.user.email) {
      throw new DomainException({
        code: ErrorCode.EMAIL_UNCHANGED,
        message: 'Digite um e-mail diferente do atual.',
      });
    }
    this.countSend(userId);
    const id = randomUUID();
    const code = newCode();
    const now = new Date();
    const data = {
      id,
      userId,
      previousEmail: auth.user.email,
      newEmail,
      codeHash: hashCode(id, code),
      attempts: 0,
      expiresAt: new Date(now.getTime() + CODE_TTL_MS),
      sendCount: 1,
      lastSentAt: now,
      ...OPEN,
    };
    await runAsUser(userId, () =>
      this.prisma.$transaction(async (tx) => {
        await tx.emailChangeRequest.updateMany({
          where: { userId, ...OPEN },
          data: { canceledAt: now },
        });
        await tx.emailChangeRequest.create({ data });
      }),
    );
    await this.sendCode(userId, newEmail, code);
    return this.view(data);
  }

  /** Outro código, para o mesmo e-mail. O anterior deixa de valer. */
  async resend({ user }: AuthSession): Promise<PendingEmailChange> {
    const open = await this.findOpen(user.id);
    if (!open) throw changeMissing();
    this.checkSendLimit(user.id);
    this.countSend(user.id);
    const code = newCode();
    const now = new Date();
    const data = {
      codeHash: hashCode(open.id, code),
      attempts: 0,
      expiresAt: new Date(now.getTime() + CODE_TTL_MS),
      sendCount: open.sendCount + 1,
      lastSentAt: now,
    };
    const { count } = await runAsUser(user.id, () =>
      this.prisma.emailChangeRequest.updateMany({
        where: { id: open.id, ...OPEN },
        data,
      }),
    );
    if (count === 0) throw changeMissing();
    await this.sendCode(user.id, open.newEmail, code);
    return this.view({ ...open, ...data });
  }

  async cancel({ user }: AuthSession): Promise<void> {
    await runAsUser(user.id, () =>
      this.prisma.emailChangeRequest.updateMany({
        where: { userId: user.id, ...OPEN },
        data: { canceledAt: new Date() },
      }),
    );
  }

  /**
   * Com o código certo, o e-mail novo passa a ser o login, e os outros
   * aparelhos saem. O antigo recebe o aviso, com o "não fui eu".
   */
  async confirm(
    auth: AuthSession,
    code: string,
    client: ClientInfo,
  ): Promise<void> {
    const userId = auth.user.id;
    const open = await this.findOpen(userId);
    if (!open) throw changeMissing();
    await this.checkCode(open, code);

    const token = randomBytes(32).toString('base64url');
    const { browser, os } = parseUserAgent(client.userAgent);
    try {
      await runAsUser(userId, () =>
        this.prisma.$transaction(async (tx) => {
          const now = new Date();
          const { count } = await tx.emailChangeRequest.updateMany({
            // Um código novo ou um cancelamento no meio derruba este.
            where: { id: open.id, codeHash: open.codeHash, ...OPEN },
            data: {
              confirmedAt: now,
              confirmedIp: client.ip,
              confirmedBrowser: browser,
              confirmedOs: os,
              notMeTokenHash: sha256(token),
              notMeExpiresAt: new Date(now.getTime() + NOT_ME_TTL_MS),
            },
          });
          if (count === 0) throw changeMissing();
          await tx.user.updateMany({
            where: { id: userId },
            data: {
              email: open.newEmail,
              emailVerifiedAt: now,
              // Um link de senha mandado ao e-mail antigo não serve mais.
              passwordResetTokenHash: null,
              passwordResetExpiresAt: null,
            },
          });
          await this.audit.recordAccount(tx, accountPerson(auth), {
            action: 'account.email_changed',
            by: 'person',
            client,
          });
        }),
      );
    } catch (err: unknown) {
      if (!isUniqueViolation(err)) throw err;
      // Alguém criou uma conta com este e-mail depois do envio do código.
      throw new DomainException({
        code: ErrorCode.ALREADY_EXISTS,
        message: 'Este e-mail não pode mais ser usado. Escolha outro.',
      });
    }
    await this.sessions.revokeAll(userId, 'email_changed', {
      except: auth.sessionId,
    });
    this.notifier.emailChanged(
      { ...accountPerson(auth), email: open.previousEmail },
      client,
      token,
    );
  }

  /** Conta a tentativa antes de conferir: pedidos juntos não ganham chances. */
  private async checkCode(
    open: EmailChangeRequest,
    code: string,
  ): Promise<void> {
    if (
      open.expiresAt.getTime() <= Date.now() ||
      open.attempts >= CODE_MAX_ATTEMPTS
    ) {
      throw new DomainException({
        code: ErrorCode.EMAIL_CODE_EXPIRED,
        message: 'Este código não vale mais. Peça outro.',
      });
    }
    const attempts = open.attempts + 1;
    const { count } = await runAsUser(open.userId, () =>
      this.prisma.emailChangeRequest.updateMany({
        where: {
          id: open.id,
          attempts: open.attempts,
          codeHash: open.codeHash,
          ...OPEN,
        },
        data: { attempts },
      }),
    );
    const typed = hashCode(open.id, code.replace(/\s/g, ''));
    if (count === 1 && safeEqual(typed, open.codeHash)) return;
    const attemptsLeft = CODE_MAX_ATTEMPTS - attempts;
    throw new DomainException({
      code: ErrorCode.EMAIL_CODE_INVALID,
      message: 'Código incorreto. Confira e tente de novo.',
      details: { attemptsLeft },
    });
  }

  /**
   * Um e-mail de outra conta não recebe código nenhum, e a tela não diz: quem
   * fica sabendo é a dona ou o dono dele.
   */
  private async sendCode(
    userId: string,
    newEmail: string,
    code: string,
  ): Promise<void> {
    this.notifier.send(
      (await this.isTaken(userId, newEmail))
        ? emailInUseEmail(newEmail)
        : emailChangeCodeEmail(newEmail, code),
    );
  }

  /**
   * De outra conta agora, ou de uma que o trocou há pouco: enquanto o "não fui
   * eu" vale, o e-mail antigo fica guardado para ela.
   */
  private async isTaken(userId: string, email: string): Promise<boolean> {
    const [user, reserved] = await runAsSystem(() =>
      Promise.all([
        this.prisma.user.findUnique({ where: { email }, select: { id: true } }),
        this.prisma.emailChangeRequest.findFirst({
          where: {
            previousEmail: email,
            userId: { not: userId },
            notMeExpiresAt: { gt: new Date() },
          },
          select: { id: true },
        }),
      ]),
    );
    return Boolean(user ?? reserved);
  }

  private findOpen(userId: string): Promise<EmailChangeRequest | null> {
    return runAsUser(userId, () =>
      this.prisma.emailChangeRequest.findFirst({
        where: { userId, ...OPEN },
      }),
    );
  }

  private checkSendLimit(userId: string): void {
    const now = Date.now();
    const hour = this.sends.peek(userId, now);
    const isFull = hour !== undefined && hour.count >= MAX_SENDS_PER_HOUR;
    const resetAt = isFull
      ? hour.resetAt
      : this.waits.peek(userId, now)?.resetAt;
    if (!resetAt) return;
    throw new DomainException({
      code: ErrorCode.RATE_LIMITED,
      message: isFull
        ? 'Você já pediu 3 códigos na última hora. Espere para pedir outro.'
        : 'Espere um pouco para pedir outro código.',
      details: { retryInSeconds: Math.ceil((resetAt - now) / 1000) },
    });
  }

  private countSend(userId: string): void {
    const now = Date.now();
    this.waits.hit(userId, RESEND_WAIT_MS, now);
    this.sends.hit(userId, HOUR_MS, now);
  }

  private view(
    open: Pick<
      EmailChangeRequest,
      'userId' | 'newEmail' | 'expiresAt' | 'attempts'
    >,
  ): PendingEmailChange {
    const now = Date.now();
    const hour = this.sends.peek(open.userId, now);
    const sendsLeft = MAX_SENDS_PER_HOUR - (hour?.count ?? 0);
    const waitUntil =
      sendsLeft === 0
        ? hour?.resetAt
        : this.waits.peek(open.userId, now)?.resetAt;
    const isExpired = open.expiresAt.getTime() <= now;
    return {
      newEmail: open.newEmail,
      expiresAt: open.expiresAt,
      attemptsLeft: isExpired ? 0 : CODE_MAX_ATTEMPTS - open.attempts,
      resendInSeconds: waitUntil ? Math.ceil((waitUntil - now) / 1000) : 0,
      sendsLeft,
    };
  }
}

const changeMissing = () =>
  new DomainException({
    code: ErrorCode.EMAIL_CHANGE_MISSING,
    message: 'Esta troca de e-mail não está mais aberta. Comece de novo.',
  });

const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
