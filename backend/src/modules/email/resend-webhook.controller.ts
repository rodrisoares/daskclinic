import {
  Controller,
  HttpCode,
  Post,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { Public } from '../../common/access/access.decorators';
import { ResendWebhookService } from './resend-webhook.service';

const header = (request: FastifyRequest, name: string): string | undefined => {
  const value = request.headers[name];
  return Array.isArray(value) ? value.join(' ') : value;
};

/** Os avisos do Resend. Quem prova a origem é a assinatura do corpo. */
@Controller('webhooks')
export class ResendWebhookController {
  constructor(private readonly webhook: ResendWebhookService) {}

  @Post('resend')
  @HttpCode(204)
  @Public({ anyOrigin: true })
  async receive(@Req() request: RawBodyRequest<FastifyRequest>): Promise<void> {
    this.webhook.verify(
      {
        id: header(request, 'svix-id'),
        timestamp: header(request, 'svix-timestamp'),
        signature: header(request, 'svix-signature'),
      },
      request.rawBody,
    );
    await this.webhook.handle(request.body);
  }
}
