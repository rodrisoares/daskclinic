import { Logger } from '@nestjs/common';
import { scrubPii } from '../../common/logging/scrub-pii';

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** O mesmo e-mail repetido com a mesma chave sai uma vez só. */
  idempotencyKey: string;
}

export interface EmailProvider {
  readonly name: string;
  /** Envia e devolve o id da mensagem no provedor, quando há um. */
  send(email: OutgoingEmail): Promise<string | undefined>;
}

/** Sem isto, um Resend travado seguraria a tarefa sem fim. */
export const RESEND_TIMEOUT_MS = 10_000;
const RESEND_URL = 'https://api.resend.com/emails';

/** O Resend, pela API dele, sem biblioteca. */
export class ResendProvider implements EmailProvider {
  readonly name = 'resend';

  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  async send(email: OutgoingEmail): Promise<string | undefined> {
    const response = await fetch(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': email.idempotencyKey,
      },
      body: JSON.stringify({
        from: this.from,
        to: email.to,
        subject: email.subject,
        html: email.html,
        text: email.text,
      }),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(
        `O Resend respondeu ${response.status}: ${scrubPii(body.slice(0, 500))}`,
      );
    }
    const body = (await response.json().catch(() => null)) as {
      id?: unknown;
    } | null;
    return typeof body?.id === 'string' ? body.id : undefined;
  }
}

/**
 * Sem a chave do Resend, o e-mail sai no terminal, com o link. Só em
 * desenvolvimento: em produção, a API não sobe sem a chave.
 */
export class ConsoleProvider implements EmailProvider {
  readonly name = 'console';
  private readonly logger = new Logger('E-mail');

  send(email: OutgoingEmail): Promise<undefined> {
    this.logger.log(`Para ${email.to}: ${email.subject}\n${email.text}`);
    return Promise.resolve(undefined);
  }
}
