import { Injectable } from '@nestjs/common';
import { type EmailChangeRequest, Prisma } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { runAsUser } from '../../../common/context/request-context';
import { safeEqual, sha256 } from '../../../common/crypto/sha256';
import { DomainException } from '../../../common/errors/domain.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import { parseUserAgent } from '../../../common/utils/user-agent';
import { PrismaService } from '../../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { invalidPassword } from '../auth-messages';
import {
  accountPerson,
  type AuthSession,
  type ClientInfo,
} from '../auth-types';
import { ConfirmationService } from '../confirmation.service';
import {
  CODE_MAX_ATTEMPTS,
  CODE_TTL_MS,
  codeExpired,
  codeWrong,
  hashCode,
  newCode,
} from '../email-code';
import { isEmailTaken } from '../email-in-use';
import { PasswordHasher } from '../password-hasher';
import { emailChangeCodeEmail, emailInUseEmail } from '../security-emails';
import { SecurityNotifier } from '../security-notifier';
import { SendLimiter } from '../send-limiter';
import { NOT_ME_TTL_MS, SessionService } from '../session.service';

export const MAX_SENDS_PER_HOUR = 3;
const SCOPE = 'email-change';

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

/**
 * A troca do e-mail de acesso. O novo só vale depois do código mandado a ele,
 * e até lá a pessoa entra com o antigo.
 */
@Injectable()
export class EmailChangeService {
  private readonly limiter = new SendLimiter(MAX_SENDS_PER_HOUR);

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
    this.limiter.count(userId);
    const id = randomUUID();
    const code = newCode();
    const now = new Date();
    const data = {
      id,
      userId,
      previousEmail: auth.user.email,
      newEmail,
      codeHash: hashCode(SCOPE, id, code),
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
    this.limiter.count(user.id);
    const code = newCode();
    const now = new Date();
    const data = {
      codeHash: hashCode(SCOPE, open.id, code),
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
      throw codeExpired();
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
    const typed = hashCode(SCOPE, open.id, code);
    if (count === 1 && safeEqual(typed, open.codeHash)) return;
    throw codeWrong(CODE_MAX_ATTEMPTS - attempts);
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
      (await isEmailTaken(this.prisma, newEmail, userId))
        ? emailInUseEmail(newEmail)
        : emailChangeCodeEmail(newEmail, code),
    );
  }

  private findOpen(userId: string): Promise<EmailChangeRequest | null> {
    return runAsUser(userId, () =>
      this.prisma.emailChangeRequest.findFirst({
        where: { userId, ...OPEN },
      }),
    );
  }

  private checkSendLimit(userId: string): void {
    const retryInSeconds = this.limiter.waitFor(userId);
    if (retryInSeconds === 0) return;
    throw new DomainException({
      code: ErrorCode.RATE_LIMITED,
      message:
        this.limiter.fullFor(userId) === null
          ? 'Espere um pouco para pedir outro código.'
          : 'Você já pediu 3 códigos na última hora. Espere para pedir outro.',
      details: { retryInSeconds },
    });
  }

  private view(
    open: Pick<
      EmailChangeRequest,
      'userId' | 'newEmail' | 'expiresAt' | 'attempts'
    >,
  ): PendingEmailChange {
    const isExpired = open.expiresAt.getTime() <= Date.now();
    return {
      newEmail: open.newEmail,
      expiresAt: open.expiresAt,
      attemptsLeft: isExpired ? 0 : CODE_MAX_ATTEMPTS - open.attempts,
      resendInSeconds: this.limiter.waitFor(open.userId),
      sendsLeft: this.limiter.left(open.userId),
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
