import {
  Body,
  Controller,
  Get,
  HttpCode,
  type MessageEvent,
  Post,
  Query,
  Sse,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import { LoggedIn } from '../../common/access/access.decorators';
import type { AuthSession } from '../auth/auth-types';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type {
  BellView,
  ChangeResult,
  NotificationPage,
} from './notification-types';
import {
  ListNotificationsDto,
  NotificationIdsDto,
  ReadNotificationsDto,
  SnoozeNotificationsDto,
  UndoNotificationsDto,
} from './notifications.dto';
import { NotificationsService } from './notifications.service';
import { NotificationsStreamService } from './notifications-stream.service';

/** O sino e a central de avisos de quem está logado. */
@Controller('notifications')
@LoggedIn()
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly live: NotificationsStreamService,
  ) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthSession,
    @Query() filters: ListNotificationsDto,
  ): Promise<NotificationPage> {
    return this.notifications.list(auth, filters);
  }

  @Get('bell')
  bell(@CurrentAuth() auth: AuthSession): Promise<BellView> {
    return this.notifications.bell(auth);
  }

  /** Diz que o sino mudou, sem dizer o quê: o front busca de novo. */
  @Sse('stream')
  stream(@CurrentAuth() auth: AuthSession): Observable<MessageEvent> {
    return this.live.stream(auth.user.id);
  }

  @Post('read')
  @HttpCode(200)
  setRead(
    @CurrentAuth() auth: AuthSession,
    @Body() { ids, isRead }: ReadNotificationsDto,
  ): Promise<ChangeResult> {
    return this.notifications.setRead(auth, ids, isRead);
  }

  @Post('read-all')
  @HttpCode(200)
  readAll(@CurrentAuth() auth: AuthSession): Promise<ChangeResult> {
    return this.notifications.readAll(auth);
  }

  @Post('snooze')
  @HttpCode(200)
  snooze(
    @CurrentAuth() auth: AuthSession,
    @Body() { ids, until }: SnoozeNotificationsDto,
  ): Promise<ChangeResult> {
    return this.notifications.snooze(auth, ids, until);
  }

  @Post('cancel-snooze')
  @HttpCode(200)
  cancelSnooze(
    @CurrentAuth() auth: AuthSession,
    @Body() { ids }: NotificationIdsDto,
  ): Promise<ChangeResult> {
    return this.notifications.cancelSnooze(auth, ids);
  }

  @Post('remove')
  @HttpCode(200)
  remove(
    @CurrentAuth() auth: AuthSession,
    @Body() { ids }: NotificationIdsDto,
  ): Promise<ChangeResult> {
    return this.notifications.remove(auth, ids);
  }

  @Post('clear-read')
  @HttpCode(200)
  clearRead(@CurrentAuth() auth: AuthSession): Promise<ChangeResult> {
    return this.notifications.clearRead(auth);
  }

  @Post('undo')
  @HttpCode(204)
  undo(
    @CurrentAuth() auth: AuthSession,
    @Body() { undo }: UndoNotificationsDto,
  ): Promise<void> {
    return this.notifications.undo(auth, undo);
  }
}
