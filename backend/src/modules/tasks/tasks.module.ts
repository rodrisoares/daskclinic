import { Module } from '@nestjs/common';
import { PricesModule } from '../prices/prices.module';
import { OwnerNotifierModule } from '../subscription/owner-notifier.module';
import { ExpiredSignupsTask, OldLogsTask } from './cleanup.tasks';
import { PriceChangeTask } from './price-change.task';
import { SubscriptionTask } from './subscription.task';
import { SCHEDULED_TASKS, type ScheduledTask } from './task';
import { TaskRunner } from './task-runner';

/** Uma tarefa nova entra aqui. */
const TASKS = [
  SubscriptionTask,
  PriceChangeTask,
  ExpiredSignupsTask,
  OldLogsTask,
];

@Module({
  imports: [OwnerNotifierModule, PricesModule],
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
