import { Injectable, Logger } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { runAsSystem } from '../../common/context/request-context';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { emailConfig } from '../../config/auth-config';
import { PrismaService } from '../../prisma/prisma.service';

/** Aviso mais velho (ou mais novo) que isto é recusado, contra repetição. */
export const WEBHOOK_TOLERANCE_MS = 5 * 60_000;

const DATE_FIELDS = {
  'email.delivered': 'deliveredAt',
  'email.bounced': 'bouncedAt',
  'email.complained': 'complainedAt',
} as const;

export interface SvixHeaders {
  id?: string;
  timestamp?: string;
  signature?: string;
}

interface ResendEvent {
  type?: unknown;
  created_at?: unknown;
  data?: {
    email_id?: unknown;
    bounce?: { type?: unknown; subType?: unknown; message?: unknown };
  };
}

/**
 * Os avisos do Resend: entregue, devolvido e marcado como spam. Cada data é
 * gravada só na primeira vez, porque o Resend repete o aviso até receber 2xx.
 */
@Injectable()
export class ResendWebhookService {
  private readonly logger = new Logger(ResendWebhookService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Confere a assinatura (Svix): HMAC-SHA256 de `id.data.corpo`. Na troca do
   * segredo, o cabeçalho traz mais de uma, e vale qualquer uma.
   */
  verify(
    { id, timestamp, signature }: SvixHeaders,
    rawBody: Buffer | undefined,
    now: number = Date.now(),
  ): void {
    const secret = emailConfig().webhookSecret;
    if (!secret) {
      throw new DomainException({
        code: ErrorCode.NOT_FOUND,
        message: 'Os avisos do Resend não estão configurados.',
      });
    }
    const refuse = () =>
      new DomainException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Assinatura do aviso inválida.',
      });
    if (!id || !timestamp || !signature || !rawBody) throw refuse();
    const age = Math.abs(now - Number(timestamp) * 1000);
    if (!(age <= WEBHOOK_TOLERANCE_MS)) throw refuse();
    const expected = createHmac(
      'sha256',
      Buffer.from(secret.replace(/^whsec_/, ''), 'base64'),
    )
      .update(`${id}.${timestamp}.`)
      .update(rawBody)
      .digest();
    const valid = signature.split(' ').some((part) => {
      if (!part.startsWith('v1,')) return false;
      const given = Buffer.from(part.slice(3), 'base64');
      return (
        given.length === expected.length && timingSafeEqual(given, expected)
      );
    });
    if (!valid) throw refuse();
  }

  /** Um aviso de outro e-mail ou de outro tipo é aceito e ignorado. */
  async handle(body: unknown): Promise<void> {
    const event = (body ?? {}) as ResendEvent;
    const messageId = event.data?.email_id;
    const field = Object.hasOwn(DATE_FIELDS, String(event.type))
      ? DATE_FIELDS[event.type as keyof typeof DATE_FIELDS]
      : undefined;
    if (!field || typeof messageId !== 'string') return;
    await runAsSystem(async () => {
      const log = await this.prisma.emailLog.findUnique({
        where: { providerMessageId: messageId },
        select: { id: true, to: true },
      });
      if (!log) return;
      await this.prisma.emailLog.updateMany({
        where: { id: log.id, [field]: null },
        data: { [field]: dateOf(event.created_at) },
      });
      const bounce = event.data?.bounce;
      if (field === 'bouncedAt' && bounce?.type === 'Permanent') {
        await this.suppress(log.to, 'BOUNCE', [bounce.subType, bounce.message]);
      } else if (field === 'complainedAt') {
        await this.suppress(log.to, 'COMPLAINT', []);
      }
    });
  }

  /** A devolução vale mais que a reclamação, e o bloqueio à mão não muda. */
  private async suppress(
    email: string,
    reason: 'BOUNCE' | 'COMPLAINT',
    parts: unknown[],
  ): Promise<void> {
    const detail =
      parts
        .filter((part) => typeof part === 'string')
        .join(': ')
        .slice(0, 500) || null;
    const { count } = await this.prisma.emailSuppression.createMany({
      data: [{ email, reason, detail }],
      skipDuplicates: true,
    });
    if (count === 0 && reason === 'BOUNCE') {
      await this.prisma.emailSuppression.updateMany({
        where: { email, reason: 'COMPLAINT' },
        data: { reason, detail },
      });
    }
    if (count > 0) {
      this.logger.warn(`Um endereço entrou na lista de bloqueio (${reason}).`);
    }
  }
}

function dateOf(value: unknown): Date {
  const date = new Date(typeof value === 'string' ? value : NaN);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}
