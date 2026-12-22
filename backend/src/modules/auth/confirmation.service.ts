import { Injectable } from '@nestjs/common';
import { FixedWindowCounter } from '../rate-limit/fixed-window';
import { sessionEnded } from './auth-messages';
import { accountPerson, type AuthSession, type ClientInfo } from './auth-types';
import { SecurityNotifier } from './security-notifier';
import { SessionService } from './session.service';

export const CONFIRMATION_MAX_FAILURES = 5;
export const CONFIRMATION_WINDOW_MS = 15 * 60_000;

/**
 * A senha ou o código pedidos de novo, dentro do sistema, para uma ação
 * sensível. Cinco erros em 15 minutos encerram a sessão: quem achou um
 * computador aberto não fica tentando. A contagem é da sessão: quem entra de
 * novo, já com a senha, começa do zero.
 */
@Injectable()
export class ConfirmationService {
  private readonly failures = new FixedWindowCounter();

  constructor(
    private readonly sessions: SessionService,
    private readonly notifier: SecurityNotifier,
  ) {}

  async confirm<T>(
    auth: AuthSession,
    client: ClientInfo,
    check: () => Promise<T | null | false>,
    refused: () => Error,
  ): Promise<T> {
    // Conta antes de conferir, para tentativas juntas não passarem do limite.
    const { count } = this.failures.hit(
      auth.sessionId,
      CONFIRMATION_WINDOW_MS,
      Date.now(),
    );
    const result = count <= CONFIRMATION_MAX_FAILURES && (await check());
    if (result) {
      this.failures.reset(auth.sessionId);
      return result;
    }
    if (count < CONFIRMATION_MAX_FAILURES) throw refused();
    const ended = await this.sessions.revoke(
      auth.user.id,
      auth.sessionId,
      'confirmation_failures',
      {
        person: accountPerson(auth),
        action: 'access.confirmation_failed',
        by: 'system',
        client,
      },
    );
    if (ended) {
      this.notifier.notify(
        'confirmation-attempts',
        accountPerson(auth),
        client,
      );
    }
    throw sessionEnded();
  }
}
