import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PricesModule } from '../prices/prices.module';
import { OwnerNotifierModule } from '../subscription/owner-notifier.module';
import { ExpiredSignupsTask, OldLogsTask } from './cleanup.tasks';
import { PriceChangeTask } from './price-change.task';
import { SubscriptionTask } from './subscription.task';
import { SupportAccessTask } from './support-access.task';
import { SCHEDULED_TASKS, type ScheduledTask } from './task';
import { TaskRunner } from './task-runner';

/** Uma tarefa nova entra aqui. */
const TASKS = [
  SubscriptionTask,
  PriceChangeTask,
  SupportAccessTask,
  ExpiredSignupsTask,
  OldLogsTask,
];

@Module({
  imports: [AuthModule, OwnerNotifierModule, PricesModule],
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
