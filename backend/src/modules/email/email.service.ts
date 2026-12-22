import { Inject, Injectable, Logger } from '@nestjs/common';
import type { EmailStatus } from '@prisma/client';
import { runAsSystem } from '../../common/context/request-context';
import { scrubPii } from '../../common/logging/scrub-pii';
import { PrismaService } from '../../prisma/prisma.service';
import { type EmailContent, renderHtml, renderText } from './email-layout';
import type { EmailProvider } from './email-provider';

export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');

export interface EmailToSend {
  to: string;
  /** Nome curto do modelo, para o registro. */
  template: string;
  content: EmailContent;
}

/**
 * Envia os e-mails do sistema e guarda um registro de cada um, sem o conteúdo.
 * Um endereço que devolveu e-mail (bounce) ou foi bloqueado à mão não recebe
 * mais nada. Quem marcou um e-mail como spam continua recebendo os de acesso e
 * segurança, que são os únicos que saem por aqui.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(EMAIL_PROVIDER) private readonly provider: EmailProvider,
  ) {}

  /** Uma falha do provedor não lança: fica no registro e no log. */
  async send({ to, template, content }: EmailToSend): Promise<EmailStatus> {
    const email = to.trim().toLowerCase();
    return runAsSystem(async () => {
      const suppressed = await this.prisma.emailSuppression.findUnique({
        where: { email },
        select: { reason: true },
      });
      const blocked = suppressed !== null && suppressed.reason !== 'COMPLAINT';
      const log = await this.prisma.emailLog.create({
        data: {
          to: email,
          subject: content.subject,
          template,
          provider: this.provider.name,
          status: blocked ? 'SUPPRESSED' : 'PENDING',
        },
        select: { id: true },
      });
      if (blocked) return 'SUPPRESSED';

      let result: { status: EmailStatus; error?: string; messageId?: string };
      try {
        const messageId = await this.provider.send({
          to: email,
          subject: content.subject,
          html: renderHtml(content),
          text: renderText(content),
          idempotencyKey: log.id,
        });
        result = { status: 'SENT', messageId };
      } catch (err: unknown) {
        const reason = err instanceof Error ? err.message : String(err);
        const error = (scrubPii(reason) ?? '').slice(0, 1000);
        this.logger.error(`O e-mail "${template}" não saiu: ${error}`);
        result = { status: 'FAILED', error };
      }
      await this.prisma.emailLog.update({
        where: { id: log.id },
        data: {
          status: result.status,
          error: result.error,
          providerMessageId: result.messageId,
          sentAt: result.status === 'SENT' ? new Date() : null,
        },
      });
      return result.status;
    });
  }
}
