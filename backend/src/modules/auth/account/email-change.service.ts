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
import {
  type AccountPerson,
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
import {
  emailChangeCodeEmail,
  emailChangeRequestedEmail,
  emailInUseEmail,
} from '../security-emails';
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

/** Quem da equipe pediu a troca do e-mail de outra pessoa. */
export interface EmailChangeRequester {
  id: string;
  name: string;
  clinic: { id: string; name: string };
}

export const OPEN_EMAIL_CHANGE = {
  confirmedAt: null,
  canceledAt: null,
} as const;
const OPEN = OPEN_EMAIL_CHANGE;

/**
 * A troca do e-mail de acesso. O novo só vale depois do código mandado a ele,
 * e até lá a pessoa entra com o antigo.
 */
@Injectable()
export class EmailChangeService {
  private readonly limiter = new SendLimiter(MAX_SENDS_PER_HOUR);

  constructor(
    private readonly prisma: PrismaService,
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
    await this.confirmation.confirmPassword(auth, password, client);
    if (newEmail === auth.user.email) {
      throw new DomainException({
        code: ErrorCode.EMAIL_UNCHANGED,
        message: 'Digite um e-mail diferente do atual.',
      });
    }
    return this.open(auth.user, newEmail);
  }

  /**
   * A troca pedida pela equipe da clínica, que já confirmou quem é. A pessoa
   * digita o código no Meu perfil, e o e-mail de hoje recebe o aviso, com o
   * "não fui eu", que só cancela a troca.
   */
  async request(
    person: AccountPerson,
    newEmail: string,
    requester: EmailChangeRequester,
  ): Promise<void> {
    const token = randomBytes(32).toString('base64url');
    await this.open(person, newEmail, {
      requestedById: requester.id,
      requestedClinicId: requester.clinic.id,
      notMeTokenHash: sha256(token),
    });
    this.notifier.changedByTeam(
      person,
      'email_change_requested',
      emailChangeRequestedEmail(person.email, requester, token),
    );
  }

  /** Antes de gravar o resto: o limite de códigos recusa a edição inteira. */
  assertCanRequest(userId: string): void {
    const retryInSeconds = this.limiter.waitFor(userId);
    if (retryInSeconds === 0) return;
    throw new DomainException({
      code: ErrorCode.RATE_LIMITED,
      message:
        this.limiter.fullFor(userId) === null
          ? 'Este e-mail acabou de receber um código. Espere um pouco para mandar outro.'
          : 'Este e-mail já recebeu 3 códigos na última hora. Espere para mandar outro.',
      details: { retryInSeconds },
    });
  }

  private async open(
    { id: userId, email }: { id: string; email: string },
    newEmail: string,
    byTeam?: {
      requestedById: string;
      requestedClinicId: string;
      notMeTokenHash: string;
    },
  ): Promise<PendingEmailChange> {
    this.limiter.count(userId);
    const id = randomUUID();
    const code = newCode();
    const now = new Date();
    const data = {
      id,
      userId,
      previousEmail: email,
      newEmail,
      ...byTeam,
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
    await this.sendCode(userId, newEmail, code, Boolean(byTeam));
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
    await this.sendCode(
      user.id,
      open.newEmail,
      code,
      open.requestedClinicId !== null,
    );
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
    byTeam: boolean,
  ): Promise<void> {
    this.notifier.send(
      (await isEmailTaken(this.prisma, newEmail, userId))
        ? emailInUseEmail(newEmail)
        : emailChangeCodeEmail(newEmail, code, byTeam),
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
