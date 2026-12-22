import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { sha256 } from '../../../common/crypto/sha256';
import { FixedWindowCounter } from '../../rate-limit/fixed-window';

export const TICKET_TTL_MS = 5 * 60_000;
export const TICKET_MAX_ATTEMPTS = 5;
/** Códigos errados da conta, somando todas as tentativas de entrada. */
export const ACCOUNT_MAX_FAILURES = 10;
export const ACCOUNT_WINDOW_MS = 15 * 60_000;
const MAX_TICKETS = 10_000;

export interface LoginTicket {
  userId: string;
  rememberMe: boolean;
  /** Marca da senha usada: se ela mudar no meio, a etapa acaba. */
  passwordTag: string;
  /** Senhas erradas antes da certa, para a auditoria. */
  passwordFailures: number;
}

/**
 * O vale entre a senha certa e o código. Fica na memória, pelo hash: reiniciar
 * a API faz a pessoa digitar a senha de novo.
 */
@Injectable()
export class LoginTicketService {
  private readonly tickets = new Map<
    string,
    LoginTicket & { attempts: number; expiresAt: number }
  >();
  private readonly accountFailures = new FixedWindowCounter();

  issue(ticket: LoginTicket): { ticket: string; expiresInSeconds: number } {
    const now = Date.now();
    // Todos duram o mesmo tempo: os mais antigos estão no começo.
    for (const [key, { expiresAt }] of this.tickets) {
      if (expiresAt > now && this.tickets.size < MAX_TICKETS) break;
      this.tickets.delete(key);
    }
    const token = randomBytes(32).toString('base64url');
    this.tickets.set(sha256(token), {
      ...ticket,
      attempts: 0,
      expiresAt: now + TICKET_TTL_MS,
    });
    return { ticket: token, expiresInSeconds: TICKET_TTL_MS / 1000 };
  }

  /** Conta uma tentativa e devolve o vale, ou `null` se ele acabou. */
  attempt(token: string): (LoginTicket & { attemptsLeft: number }) | null {
    const key = sha256(token);
    const ticket = this.tickets.get(key);
    if (!ticket) return null;
    ticket.attempts += 1;
    if (
      ticket.expiresAt <= Date.now() ||
      ticket.attempts > TICKET_MAX_ATTEMPTS
    ) {
      this.tickets.delete(key);
      return null;
    }
    return { ...ticket, attemptsLeft: TICKET_MAX_ATTEMPTS - ticket.attempts };
  }

  drop(token: string): void {
    this.tickets.delete(sha256(token));
  }

  /** Conta um código na conta. Passou do teto: os segundos de espera. */
  hitAccount(userId: string): { failures: number; blockedFor: number | null } {
    const now = Date.now();
    const { count, resetAt } = this.accountFailures.hit(
      userId,
      ACCOUNT_WINDOW_MS,
      now,
    );
    return {
      failures: count,
      blockedFor:
        count > ACCOUNT_MAX_FAILURES ? Math.ceil((resetAt - now) / 1000) : null,
    };
  }

  clearAccount(userId: string): void {
    this.accountFailures.reset(userId);
  }
}
