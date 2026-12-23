import { Injectable, Logger } from '@nestjs/common';
import { runAsSystem } from '../../common/context/request-context';
import { sha256 } from '../../common/crypto/sha256';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { inBackground } from '../../common/utils/in-background';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { SessionTokens } from './auth-cookies';
import { captchaMissing, tooManyAttempts } from './auth-messages';
import type { ClientInfo, SignIn } from './auth-types';
import {
  ALERT_AFTER_FAILURES,
  LoginAttemptsService,
  MAX_FAILURES,
} from './login-attempts.service';
import { PasswordHasher } from './password-hasher';
import { SecurityNotifier } from './security-notifier';
import { SessionService } from './session.service';
import { TurnstileService } from './turnstile.service';
import {
  ACCOUNT_MAX_FAILURES,
  LoginTicketService,
} from './two-factor/login-ticket.service';
import { codeInvalid, TwoFactorService } from './two-factor/two-factor.service';

export interface LoginInput {
  email: string;
  password: string;
  rememberMe: boolean;
  captchaToken?: string;
}

export type LoginResult =
  | {
      kind: 'session';
      sessionId: string;
      userId: string;
      tokens: SessionTokens;
    }
  | { kind: 'two-factor'; ticket: string; expiresInSeconds: number };

export type OpenedSession = Extract<LoginResult, { kind: 'session' }>;

/**
 * O que fazer com quem já provou quem é, antes de abrir a sessão: aceitar um
 * convite. Com ele, entra também quem ainda não está em clínica nenhuma.
 */
export type BeforeEntering = (person: LoginPerson) => Promise<void>;

/** O que o login lê da conta. O hash da senha só sai aqui. */
const LOGIN_SELECT = {
  id: true,
  email: true,
  passwordHash: true,
  platformRole: true,
  isActive: true,
  passwordLockedAt: true,
  mustChangePassword: true,
  tempPasswordExpiresAt: true,
  tempPasswordSetBy: { select: { id: true, name: true } },
  twoFactor: { select: { enabledAt: true } },
  memberships: {
    where: { isActive: true },
    select: {
      id: true,
      clinic: { select: { id: true, name: true, timezone: true } },
    },
  },
} as const;

/** Entrar: a senha e, para quem tem 2FA, o código. */
@Injectable()
export class LoginService {
  private readonly logger = new Logger(LoginService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly attempts: LoginAttemptsService,
    private readonly turnstile: TurnstileService,
    private readonly tickets: LoginTicketService,
    private readonly twoFactor: TwoFactorService,
    private readonly sessions: SessionService,
    private readonly notifier: SecurityNotifier,
    private readonly audit: AuditService,
  ) {}

  async login(
    input: LoginInput,
    client: ClientInfo,
    beforeEntering?: BeforeEntering,
  ): Promise<LoginResult> {
    const { email, password } = input;
    this.attempts.assertNotLocked(email, client.network);
    await this.checkCaptcha(input.captchaToken, client.network);

    const { attempt, accountFailures } = this.attempts.begin(
      email,
      client.network,
    );
    const user = await this.findUser({ email });
    if (!(await this.hasher.matches(password, user?.passwordHash)) || !user) {
      if (user && accountFailures === ALERT_AFTER_FAILURES) {
        this.notifier.notify('login-attempts', user, client);
      }
      if (user && attempt === MAX_FAILURES) {
        this.recordLock('access.password_locked', user, client);
      }
      this.attempts.failed(email, client.network, attempt);
      throw new DomainException({
        code: ErrorCode.INVALID_CREDENTIALS,
        message: 'E-mail ou senha incorretos.',
        details: {
          captchaRequired: this.needsCaptcha(client.network),
          attemptsLeft: MAX_FAILURES - attempt,
        },
      });
    }
    this.attempts.succeeded(email, client.network);

    // Só quem acertou a senha fica sabendo por que não entra.
    assertCanEnter(user, !beforeEntering);
    if (user.twoFactor?.enabledAt) {
      return {
        kind: 'two-factor',
        ...this.tickets.issue({
          userId: user.id,
          rememberMe: input.rememberMe,
          passwordTag: tagOf(user.passwordHash),
          passwordFailures: attempt - 1,
        }),
      };
    }
    const ready = await this.prepare(user, beforeEntering);
    return this.enter(ready, input.rememberMe, client, {
      method: 'PASSWORD',
      passwordFailures: attempt - 1,
      codeFailures: 0,
    });
  }

  /** A segunda etapa: o vale da senha e o código. */
  async verifyCode(
    ticketToken: string,
    code: string,
    client: ClientInfo,
    beforeEntering?: BeforeEntering,
  ): Promise<OpenedSession> {
    const expired = () =>
      new DomainException({
        code: ErrorCode.TWO_FACTOR_TICKET_INVALID,
        message: 'Esta etapa terminou. Entre com a senha de novo.',
      });
    const ticket = this.tickets.attempt(ticketToken);
    if (!ticket) throw expired();
    const { failures, blockedFor } = this.tickets.hitAccount(ticket.userId);
    if (blockedFor !== null) throw tooManyAttempts(blockedFor);

    const user = await this.findUser({ id: ticket.userId });
    if (!user || tagOf(user.passwordHash) !== ticket.passwordTag) {
      this.tickets.drop(ticketToken);
      throw expired();
    }
    assertCanEnter(user, !beforeEntering);

    const kind = await this.twoFactor.consumeCode(user, code, client);
    if (!kind) {
      if (failures === ACCOUNT_MAX_FAILURES) {
        this.recordLock('access.code_locked', user, client);
        this.notifier.notify('two-factor-attempts', user, client);
      }
      if (ticket.attemptsLeft === 0) {
        this.tickets.drop(ticketToken);
        throw expired();
      }
      throw codeInvalid({ attemptsLeft: ticket.attemptsLeft });
    }
    this.tickets.drop(ticketToken);
    this.tickets.clearAccount(user.id);
    if (kind === 'recovery') {
      this.notifier.notify('two-factor-recovery-code-used', user, client);
    }
    const ready = await this.prepare(user, beforeEntering);
    return this.enter(ready, ticket.rememberMe, client, {
      method: kind === 'app' ? 'APP_CODE' : 'RECOVERY_CODE',
      passwordFailures: ticket.passwordFailures,
      codeFailures: failures - 1,
    });
  }

  /** Lê a conta de novo: ela acabou de ganhar uma clínica. */
  private async prepare(
    user: LoginUser,
    beforeEntering?: BeforeEntering,
  ): Promise<LoginUser> {
    if (!beforeEntering) return user;
    await beforeEntering(user);
    return (await this.findUser({ id: user.id })) ?? user;
  }

  private async enter(
    user: LoginUser,
    rememberMe: boolean,
    client: ClientInfo,
    signIn: SignIn,
  ): Promise<OpenedSession> {
    const { notMeToken, ...session } = await this.sessions.open(
      user,
      signIn,
      rememberMe,
      client,
    );
    if (notMeToken) this.notifier.newDevice(user, client, notMeToken);
    // Com uma clínica só, a pessoa já entra nela.
    if (user.memberships.length === 1) {
      const [{ id, clinic }] = user.memberships;
      await this.sessions.noteClinicAccess(clinic.id, id);
    }
    return { kind: 'session', userId: user.id, ...session };
  }

  /**
   * O bloqueio na auditoria. Fica fora da resposta: a demora de gravar diria a
   * quem tenta que a conta existe.
   */
  private recordLock(
    action: 'access.password_locked' | 'access.code_locked',
    user: LoginUser,
    client: ClientInfo,
  ): void {
    inBackground(this.logger, 'bloqueio na auditoria', () =>
      runAsSystem(() =>
        this.prisma.$transaction((tx) =>
          this.audit.recordAccount(tx, user, { action, by: 'system', client }),
        ),
      ),
    );
  }

  private needsCaptcha(network: string): boolean {
    return this.turnstile.enabled && this.attempts.captchaRequired(network);
  }

  private async checkCaptcha(
    token: string | undefined,
    network: string,
  ): Promise<void> {
    if (!this.needsCaptcha(network)) return;
    if (token && (await this.turnstile.verify(token, network))) return;
    throw captchaMissing(Boolean(token));
  }

  private findUser(where: { email: string } | { id: string }) {
    return runAsSystem(() =>
      this.prisma.user.findUnique({ where, select: LOGIN_SELECT }),
    );
  }
}

type LoginUser = NonNullable<Awaited<ReturnType<LoginService['findUser']>>>;
export type LoginPerson = Pick<LoginUser, 'id' | 'email' | 'platformRole'>;

const tagOf = (passwordHash: string) => sha256(passwordHash).slice(0, 16);

function assertCanEnter(user: LoginUser, needsClinic: boolean): void {
  const hasPlace = user.platformRole !== null || user.memberships.length > 0;
  if (!user.isActive || (needsClinic && !hasPlace)) {
    throw new DomainException({
      code: ErrorCode.ACCOUNT_DISABLED,
      message:
        'O seu acesso está desativado. Fale com o dono da clínica para voltar a entrar.',
    });
  }
  if (user.passwordLockedAt) {
    throw new DomainException({
      code: ErrorCode.PASSWORD_LOCKED,
      message:
        'Esta senha foi bloqueada por segurança. Crie uma senha nova para entrar.',
    });
  }
  const { mustChangePassword, tempPasswordExpiresAt } = user;
  if (
    mustChangePassword &&
    tempPasswordExpiresAt &&
    tempPasswordExpiresAt.getTime() <= Date.now()
  ) {
    throw new DomainException({
      code: ErrorCode.TEMP_PASSWORD_EXPIRED,
      message: 'A senha temporária venceu. Peça uma nova a quem a criou.',
      details: {
        expiredAt: tempPasswordExpiresAt.toISOString(),
        setById: user.tempPasswordSetBy?.id ?? null,
        setByName: user.tempPasswordSetBy?.name ?? null,
        clinicName: user.memberships[0]?.clinic.name ?? null,
      },
    });
  }
}
