import { Module } from '@nestjs/common';
import { NotificationListener } from './notification-listener';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { NotificationsStreamService } from './notifications-stream.service';

/** O sino. Quem precisa avisar alguém importa este módulo e usa o `send()`. */
@Module({
  controllers: [NotificationsController],
  providers: [
    NotificationListener,
    NotificationsService,
    NotificationsStreamService,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
