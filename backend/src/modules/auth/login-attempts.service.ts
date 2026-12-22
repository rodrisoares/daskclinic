import { Injectable, Logger } from '@nestjs/common';
import { sha256 } from '../../common/crypto/sha256';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { FixedWindowCounter } from '../rate-limit/fixed-window';

export const MAX_FAILURES = 5;
export const LOCK_MS = 30 * 60_000;
export const CAPTCHA_AFTER_FAILURES = 3;
/** Senhas erradas na conta, de qualquer lugar, que avisam a pessoa. */
export const ALERT_AFTER_FAILURES = 20;
export const ALERT_WINDOW_MS = 60 * 60_000;

/**
 * As senhas erradas do login. O bloqueio é da conta naquele endereço (IP):
 * quem erra de propósito a senha de outra pessoa não a tranca do lado de fora.
 * Um e-mail que não existe conta igual, para o bloqueio não revelar quem tem
 * conta. Fica na memória: reiniciar a API zera.
 */
@Injectable()
export class LoginAttemptsService {
  private readonly logger = new Logger('Login');
  private readonly failures = new FixedWindowCounter();
  private readonly locks = new FixedWindowCounter();
  private readonly byIp = new FixedWindowCounter();
  private readonly byAccount = new FixedWindowCounter();

  /** Recusa quem está bloqueado. */
  assertNotLocked(email: string, ip: string): void {
    const lock = this.locks.peek(keyOf(email, ip), Date.now());
    if (lock) throw lockedError(email, ip, lock.resetAt);
  }

  captchaRequired(ip: string): boolean {
    return (
      (this.byIp.peek(ip, Date.now())?.count ?? 0) >= CAPTCHA_AFTER_FAILURES
    );
  }

  /**
   * Conta a tentativa antes de conferir a senha. Assim, muitas ao mesmo tempo
   * não passam do limite; se a senha estiver certa, o `succeeded()` zera.
   */
  begin(
    email: string,
    ip: string,
  ): { attempt: number; accountFailures: number } {
    const now = Date.now();
    const { count, resetAt } = this.failures.hit(
      keyOf(email, ip),
      LOCK_MS,
      now,
    );
    if (count > MAX_FAILURES) throw lockedError(email, ip, resetAt);
    this.byIp.hit(ip, LOCK_MS, now);
    const account = this.byAccount.hit(email, ALERT_WINDOW_MS, now);
    return { attempt: count, accountFailures: account.count };
  }

  /** A senha estava errada. Na 5ª, bloqueia e lança o erro do bloqueio. */
  failed(email: string, ip: string, attempt: number): void {
    if (attempt < MAX_FAILURES) return;
    const key = keyOf(email, ip);
    const { resetAt } = this.locks.hit(key, LOCK_MS, Date.now());
    this.failures.reset(key);
    const error = lockedError(email, ip, resetAt);
    const { supportCode } = error.details as { supportCode: string };
    this.logger.warn(
      `Entrada bloqueada por 30 minutos. Código ${supportCode}.`,
    );
    throw error;
  }

  /** A senha estava certa. */
  succeeded(email: string, ip: string): void {
    this.failures.reset(keyOf(email, ip));
    this.byIp.reset(ip);
    this.byAccount.reset(email);
  }

  /** Senha redefinida: solta a conta em todos os endereços. */
  clearAccount(email: string): void {
    this.failures.resetPrefix(keyOf(email, ''));
    this.locks.resetPrefix(keyOf(email, ''));
    this.byAccount.reset(email);
  }
}

// O espaço não existe num e-mail nem num IP.
const keyOf = (email: string, ip: string) => `${email} ${ip}`;

function lockedError(
  email: string,
  ip: string,
  unlockAt: number,
): DomainException {
  // O mesmo bloqueio mostra sempre o mesmo código, que também está no log.
  const code = BigInt(`0x${sha256(`${keyOf(email, ip)} ${unlockAt}`)}`)
    .toString(36)
    .toUpperCase();
  return new DomainException({
    code: ErrorCode.LOGIN_LOCKED,
    message:
      'Foram 5 tentativas erradas seguidas. Por segurança, a entrada fica bloqueada por 30 minutos.',
    details: {
      unlockAt: new Date(unlockAt).toISOString(),
      retryInSeconds: Math.max(1, Math.ceil((unlockAt - Date.now()) / 1000)),
      supportCode: `BLQ-${code.slice(0, 4)}-${code.slice(4, 6)}`,
    },
  });
}
