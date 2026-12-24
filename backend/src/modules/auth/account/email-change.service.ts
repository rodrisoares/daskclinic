import { Injectable } from '@nestjs/common';
import { type EmailChangeRequest, Prisma } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  runAsSystem,
  runAsUser,
} from '../../../common/context/request-context';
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
  emailChangeLinkEmail,
  emailChangeRequestedEmail,
  emailChangeRequestedBySupportEmail,
  emailInUseEmail,
} from '../security-emails';
import { SecurityNotifier } from '../security-notifier';
import { SendLimiter } from '../send-limiter';
import { NOT_ME_TTL_MS, SessionService } from '../session.service';

export const MAX_SENDS_PER_HOUR = 3;
/** O link da troca pedida pelo suporte. */
export const LINK_TTL_MS = 24 * 60 * 60_000;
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
/** A troca que se confirma com o código. A do suporte tem um link. */
export const OPEN_BY_CODE = { ...OPEN, confirmTokenHash: null } as const;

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
    const token = newToken();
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

  /**
   * A troca feita pelo suporte, para quem perdeu o acesso ao e-mail: o link vai
   * para o e-mail novo, e basta clicar, sem entrar na conta. Quem chama já
   * confirmou a identidade e conferiu que o e-mail está livre.
   */
  async requestBySupport(
    person: AccountPerson,
    newEmail: string,
    requester: { id: string; clinicId: string },
  ): Promise<void> {
    this.limiter.count(person.id);
    const [link, notMe] = [newToken(), newToken()];
    const now = new Date();
    await this.replaceOpen(person.id, {
      id: randomUUID(),
      previousEmail: person.email,
      newEmail,
      requestedById: requester.id,
      requestedClinicId: requester.clinicId,
      confirmTokenHash: sha256(link),
      notMeTokenHash: sha256(notMe),
      expiresAt: new Date(now.getTime() + LINK_TTL_MS),
      lastSentAt: now,
    });
    this.notifier.send(emailChangeLinkEmail(newEmail, link));
    this.notifier.changedByTeam(
      person,
      'email_change_requested',
      emailChangeRequestedBySupportEmail(person.email, notMe),
    );
  }

  /** Abrir o link só mostra o e-mail novo: quem muda é o "Confirmar". */
  async previewLink(token: string): Promise<{ newEmail: string }> {
    const { newEmail } = await this.findByLink(token);
    return { newEmail };
  }

  /** Todas as sessões saem: quem clicou não está dentro de nenhuma. */
  async confirmLink(token: string, client: ClientInfo): Promise<void> {
    const { user, ...change } = await this.findByLink(token);
    await this.apply(
      { ...user, email: change.previousEmail },
      change,
      client,
      change.requestedClinicId ?? undefined,
    );
  }

  private async findByLink(token: string) {
    const change = await runAsSystem(() =>
      this.prisma.emailChangeRequest.findFirst({
        where: {
          confirmTokenHash: sha256(token),
          expiresAt: { gt: new Date() },
          ...OPEN,
          user: { isActive: true },
        },
        include: {
          user: {
            select: {
              id: true,
              platformRole: true,
              memberships: {
                where: { isActive: true },
                select: { clinic: { select: { id: true, timezone: true } } },
              },
            },
          },
        },
      }),
    );
    if (change) return change;
    throw linkInvalid();
  }

  /** Antes de gravar o resto: o limite de códigos recusa a edição inteira. */
  assertCanRequest(userId: string, what: 'código' | 'link' = 'código'): void {
    const retryInSeconds = this.limiter.waitFor(userId);
    if (retryInSeconds === 0) return;
    throw new DomainException({
      code: ErrorCode.RATE_LIMITED,
      message:
        this.limiter.fullFor(userId) === null
          ? `Este e-mail acabou de receber um ${what}. Espere um pouco para mandar outro.`
          : `Este e-mail já recebeu 3 ${what === 'link' ? 'links' : 'códigos'} na última hora. Espere para mandar outro.`,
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
    await this.replaceOpen(userId, data);
    await this.sendCode(userId, newEmail, code, Boolean(byTeam));
    return this.view({ userId, ...data });
  }

  /** Uma troca aberta por pessoa: a nova derruba a anterior. */
  private async replaceOpen(
    userId: string,
    data: Omit<Prisma.EmailChangeRequestUncheckedCreateInput, 'userId'>,
  ): Promise<void> {
    await runAsUser(userId, () =>
      this.prisma.$transaction(async (tx) => {
        await tx.emailChangeRequest.updateMany({
          where: { userId, ...OPEN },
          data: { canceledAt: new Date() },
        });
        await tx.emailChangeRequest.create({ data: { userId, ...data } });
      }),
    );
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
        where: { userId: user.id, ...OPEN_BY_CODE },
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
    await this.apply(accountPerson(auth), open, client);
    await this.sessions.revokeAll(userId, 'email_changed', {
      except: auth.sessionId,
    });
  }

  private async apply(
    person: AccountPerson,
    open: Pick<
      EmailChangeRequest,
      'id' | 'codeHash' | 'newEmail' | 'previousEmail'
    >,
    client: ClientInfo,
    /** A clínica por onde o suporte pediu a troca. */
    supportClinicId?: string,
  ): Promise<void> {
    const userId = person.id;
    const token = newToken();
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
          if (count === 0)
            throw supportClinicId ? linkInvalid() : changeMissing();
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
          await this.audit.recordAccount(tx, person, {
            action: 'account.email_changed',
            by: 'person',
            client,
          });
          if (supportClinicId) {
            await this.audit.record(
              tx,
              { clinicIds: [], platform: true },
              {
                action: 'account.email_changed',
                actorId: userId,
                entity: { type: 'User', id: userId },
                client,
                onPlatform: { aboutClinic: supportClinicId },
              },
            );
          }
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
    // Sem uma sessão para poupar, saem todas.
    if (supportClinicId) {
      await this.sessions.revokeAll(userId, 'email_changed');
    }
    this.notifier.emailChanged(
      { ...person, email: open.previousEmail },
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
    if (count === 1 && safeEqual(typed, open.codeHash ?? '')) return;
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
        where: { userId, ...OPEN_BY_CODE },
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

const newToken = () => randomBytes(32).toString('base64url');

const linkInvalid = () =>
  new DomainException({
    code: ErrorCode.EMAIL_LINK_INVALID,
    message: 'Este link não vale mais. Peça outro ao suporte.',
  });

const changeMissing = () =>
  new DomainException({
    code: ErrorCode.EMAIL_CHANGE_MISSING,
    message: 'Esta troca de e-mail não está mais aberta. Comece de novo.',
  });

const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
