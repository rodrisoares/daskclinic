import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OwnerNotifier } from './owner-notifier';

/** À parte da assinatura, que depende do login: os preços também avisam. */
@Module({
  imports: [EmailModule, NotificationsModule],
  providers: [OwnerNotifier],
  exports: [OwnerNotifier],
})
export class OwnerNotifierModule {}
