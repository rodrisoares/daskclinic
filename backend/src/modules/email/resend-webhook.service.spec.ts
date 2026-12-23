import type { PrismaService } from '../../prisma/prisma.service';
import { ResendWebhookService } from './resend-webhook.service';

it('um aviso vazio ou de outro tipo é ignorado, sem tocar no banco', async () => {
  // Sem banco nenhum: usá-lo quebraria o teste.
  const service = new ResendWebhookService(
    undefined as unknown as PrismaService,
  );
  await expect(service.handle(undefined)).resolves.toBeUndefined();
  await expect(
    service.handle({ type: 'email.opened', data: { email_id: 'x' } }),
  ).resolves.toBeUndefined();
});
