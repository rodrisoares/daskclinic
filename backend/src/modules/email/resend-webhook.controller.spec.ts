import type { RawBodyRequest } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { ResendWebhookController } from './resend-webhook.controller';
import type { ResendWebhookService } from './resend-webhook.service';

it('um cabeçalho repetido chega inteiro à conferência da assinatura', async () => {
  const verify = jest.fn();
  const handle = jest.fn();
  const controller = new ResendWebhookController({
    verify,
    handle,
  } as unknown as ResendWebhookService);
  const rawBody = Buffer.from('{}');
  await controller.receive({
    headers: { 'svix-id': 'a', 'svix-signature': ['v1,x', 'v1,y'] },
    body: {},
    rawBody,
  } as unknown as RawBodyRequest<FastifyRequest>);
  expect(verify).toHaveBeenCalledWith(
    { id: 'a', timestamp: undefined, signature: 'v1,x v1,y' },
    rawBody,
  );
  expect(handle).toHaveBeenCalledWith({});
});
