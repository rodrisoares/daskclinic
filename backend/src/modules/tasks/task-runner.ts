import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common';
import { runAsSystem } from '../../common/context/request-context';
import { scrubPii } from '../../common/logging/scrub-pii';
import {
  DEFAULT_TIME_ZONE,
  localDate,
  zonedToUtc,
} from '../../common/utils/zoned-time';
import { PrismaService } from '../../prisma/prisma.service';
import { type Schedule, SCHEDULED_TASKS, type ScheduledTask } from './task';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** O último horário marcado que já passou. */
export function lastSlot(
  schedule: Exclude<Schedule, { every: 'minute' }>,
  now: Date,
): Date {
  if (schedule.every === 'hour') {
    return new Date(Math.floor(now.getTime() / HOUR_MS) * HOUR_MS);
  }
  const hour = String(schedule.atHour).padStart(2, '0');
  const slotOn = (day: Date) =>
    zonedToUtc(
      `${localDate(day, DEFAULT_TIME_ZONE)}T${hour}:00`,
      DEFAULT_TIME_ZONE,
    ) as Date;
  const today = slotOn(now);
  return today <= now ? today : slotOn(new Date(now.getTime() - DAY_MS));
}

/**
 * Roda as tarefas agendadas. A cada minuto, e logo na subida, confere o último
 * horário de cada uma: o que passou com a API desligada roda quando ela volta.
 * Cada horário é gravado antes de rodar, e a chave única do banco faz só uma
 * instância da API ficar com ele.
 */
@Injectable()
export class TaskRunner implements OnModuleDestroy {
  private readonly logger = new Logger(TaskRunner.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  /** O horário já conferido de cada tarefa, para não ir ao banco à toa. */
  private readonly checked = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    @Inject(SCHEDULED_TASKS) private readonly tasks: readonly ScheduledTask[],
  ) {}

  /** Só o `main.ts` chama: num teste, nada roda sozinho. */
  start(): void {
    this.timer = setInterval(() => this.wake(), MINUTE_MS);
    this.wake();
  }

  /** Espera a tarefa em curso, antes de o banco se desligar. */
  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    await this.running;
  }

  /** Confere todas, uma por vez. A falha de uma não impede as outras. */
  async runDue(now = new Date()): Promise<void> {
    for (const task of this.tasks) {
      try {
        await this.runTask(task, now);
      } catch (err: unknown) {
        this.logger.error(
          `Falha na tarefa ${task.name}.`,
          err instanceof Error ? err.stack : String(err),
        );
      }
    }
  }

  private wake(): void {
    // Uma rodada longa não se sobrepõe à seguinte.
    this.running ??= this.runDue().finally(() => {
      this.running = undefined;
    });
  }

  private async runTask(task: ScheduledTask, now: Date): Promise<void> {
    const { name, schedule } = task;
    if (schedule.every === 'minute') {
      await task.run(now);
      return;
    }
    const slot = lastSlot(schedule, now);
    if (this.checked.get(name) === slot.getTime()) return;
    const { count } = await runAsSystem(() =>
      this.prisma.cronExecution.createMany({
        data: [{ name, scheduledFor: slot, startedAt: now }],
        skipDuplicates: true,
      }),
    );
    this.checked.set(name, slot.getTime());
    if (count === 0) return;
    try {
      const metadata = await task.run(now);
      await this.finish(name, slot, { status: 'SUCCEEDED', metadata });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      await this.finish(name, slot, {
        status: 'FAILED',
        error: scrubPii(message)?.slice(0, 2000),
      });
      throw err;
    }
  }

  private async finish(
    name: string,
    scheduledFor: Date,
    result: {
      status: 'SUCCEEDED' | 'FAILED';
      metadata?: Awaited<ReturnType<ScheduledTask['run']>>;
      error?: string;
    },
  ): Promise<void> {
    await runAsSystem(() =>
      this.prisma.cronExecution.updateMany({
        where: { name, scheduledFor },
        data: { ...result, finishedAt: new Date() },
      }),
    );
  }
}
