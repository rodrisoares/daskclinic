import { Injectable } from '@nestjs/common';
import { runAsSystem } from '../../common/context/request-context';
import { sha256 } from '../../common/crypto/sha256';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { PrismaService } from '../../prisma/prisma.service';
import type { SessionTokens } from './auth-cookies';
import { tooManyAttempts } from './auth-messages';
import type { ClientInfo } from './auth-types';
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

type OpenedSession = Extract<LoginResult, { kind: 'session' }>;

/** O que o login lê da conta. O hash da senha só sai aqui. */
const LOGIN_SELECT = {
  id: true,
  email: true,
  passwordHash: true,
  platformRole: true,
  isActive: true,
  mustChangePassword: true,
  tempPasswordExpiresAt: true,
  tempPasswordSetBy: { select: { id: true, name: true } },
  twoFactor: { select: { enabledAt: true } },
  memberships: {
    where: { isActive: true },
    select: { id: true, clinic: { select: { id: true, name: true } } },
  },
} as const;

/** Entrar: a senha e, para quem tem 2FA, o código. */
@Injectable()
export class LoginService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly attempts: LoginAttemptsService,
    private readonly turnstile: TurnstileService,
    private readonly tickets: LoginTicketService,
    private readonly twoFactor: TwoFactorService,
    private readonly sessions: SessionService,
    private readonly notifier: SecurityNotifier,
  ) {}

  async login(input: LoginInput, client: ClientInfo): Promise<LoginResult> {
    const { email, password } = input;
    this.attempts.assertNotLocked(email, client.ip);
    await this.checkCaptcha(input.captchaToken, client.ip);

    const { attempt, accountFailures } = this.attempts.begin(email, client.ip);
    const user = await this.findUser({ email });
    if (!(await this.hasher.matches(password, user?.passwordHash)) || !user) {
      if (user && accountFailures === ALERT_AFTER_FAILURES) {
        this.notifier.notify('login-attempts', user.email, client);
      }
      this.attempts.failed(email, client.ip, attempt);
      throw new DomainException({
        code: ErrorCode.INVALID_CREDENTIALS,
        message: 'E-mail ou senha incorretos.',
        details: {
          captchaRequired: this.needsCaptcha(client.ip),
          attemptsLeft: MAX_FAILURES - attempt,
        },
      });
    }
    this.attempts.succeeded(email, client.ip);

    // Só quem acertou a senha fica sabendo por que não entra.
    assertCanEnter(user);
    if (user.twoFactor?.enabledAt) {
      return {
        kind: 'two-factor',
        ...this.tickets.issue({
          userId: user.id,
          rememberMe: input.rememberMe,
          passwordTag: tagOf(user.passwordHash),
        }),
      };
    }
    return this.enter(user, input.rememberMe, client);
  }

  /** A segunda etapa: o vale da senha e o código. */
  async verifyCode(
    ticketToken: string,
    code: string,
    client: ClientInfo,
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
    assertCanEnter(user);

    const kind = await this.twoFactor.consumeCode(user.id, code);
    if (!kind) {
      if (failures === ACCOUNT_MAX_FAILURES) {
        this.notifier.notify('two-factor-attempts', user.email, client);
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
      this.notifier.notify('two-factor-recovery-code-used', user.email, client);
    }
    return this.enter(user, ticket.rememberMe, client);
  }

  private async enter(
    user: LoginUser,
    rememberMe: boolean,
    client: ClientInfo,
  ): Promise<OpenedSession> {
    const session = await this.sessions.open(user.id, rememberMe, client);
    // Com uma clínica só, a pessoa já entra nela.
    if (user.memberships.length === 1) {
      const [{ id, clinic }] = user.memberships;
      await this.sessions.noteClinicAccess(clinic.id, id);
    }
    return { kind: 'session', userId: user.id, ...session };
  }

  private needsCaptcha(ip: string): boolean {
    return this.turnstile.enabled && this.attempts.captchaRequired(ip);
  }

  private async checkCaptcha(
    token: string | undefined,
    ip: string,
  ): Promise<void> {
    if (!this.needsCaptcha(ip)) return;
    if (token && (await this.turnstile.verify(token, ip))) return;
    throw new DomainException({
      code: ErrorCode.CAPTCHA_REQUIRED,
      message: token
        ? 'A verificação não valeu. Faça de novo para continuar.'
        : 'Confirme que você é humano para continuar.',
    });
  }

  private findUser(where: { email: string } | { id: string }) {
    return runAsSystem(() =>
      this.prisma.user.findUnique({ where, select: LOGIN_SELECT }),
    );
  }
}

type LoginUser = NonNullable<Awaited<ReturnType<LoginService['findUser']>>>;

const tagOf = (passwordHash: string) => sha256(passwordHash).slice(0, 16);

function assertCanEnter(user: LoginUser): void {
  if (!user.isActive || (!user.platformRole && user.memberships.length === 0)) {
    throw new DomainException({
      code: ErrorCode.ACCOUNT_DISABLED,
      message:
        'O seu acesso está desativado. Fale com o dono da clínica para voltar a entrar.',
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
