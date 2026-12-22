import { Module } from '@nestjs/common';
import { emailConfig } from '../../config/auth-config';
import { ConsoleProvider, ResendProvider } from './email-provider';
import { EMAIL_PROVIDER, EmailService } from './email.service';
import { ResendWebhookController } from './resend-webhook.controller';
import { ResendWebhookService } from './resend-webhook.service';

/** Os e-mails do sistema: envio, registro e avisos de entrega. */
@Module({
  controllers: [ResendWebhookController],
  providers: [
    {
      provide: EMAIL_PROVIDER,
      useFactory: () => {
        const { resendApiKey, from } = emailConfig();
        return resendApiKey
          ? new ResendProvider(resendApiKey, from)
          : new ConsoleProvider();
      },
    },
    EmailService,
    ResendWebhookService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
