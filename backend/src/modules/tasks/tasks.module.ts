import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ExpiredSignupsTask, OldLogsTask } from './cleanup.tasks';
import { SubscriptionTask } from './subscription.task';
import { SCHEDULED_TASKS, type ScheduledTask } from './task';
import { TaskRunner } from './task-runner';

/** Uma tarefa nova entra aqui. */
const TASKS = [SubscriptionTask, ExpiredSignupsTask, OldLogsTask];

@Module({
  imports: [EmailModule, NotificationsModule],
  providers: [
    TaskRunner,
    ...TASKS,
    {
      provide: SCHEDULED_TASKS,
      inject: TASKS,
      useFactory: (...tasks: ScheduledTask[]) => tasks,
    },
  ],
})
export class TasksModule {}
