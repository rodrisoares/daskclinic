import { Injectable } from '@nestjs/common';
import { runAsSystem } from '../../common/context/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import type { ScheduledTask } from './task';

const DAY_MS = 24 * 60 * 60_000;
export const LOG_RETENTION_DAYS = 90;

/** Os cadastros que ninguém confirmou no prazo do link. */
@Injectable()
export class ExpiredSignupsTask implements ScheduledTask {
  readonly name = 'expired-signups';
  readonly schedule = { every: 'hour' } as const;

  constructor(private readonly prisma: PrismaService) {}

  async run(now: Date) {
    const { count } = await runAsSystem(() =>
      this.prisma.pendingSignup.deleteMany({
        where: { linkExpiresAt: { lte: now } },
      }),
    );
    return { deleted: count };
  }
}

/** Os registros técnicos antigos: as recusas do limite, os da CSP e as tarefas que rodaram. */
@Injectable()
export class OldLogsTask implements ScheduledTask {
  readonly name = 'old-logs';
  readonly schedule = { every: 'day', atHour: 3 } as const;

  constructor(private readonly prisma: PrismaService) {}

  async run(now: Date) {
    const limit = new Date(now.getTime() - LOG_RETENTION_DAYS * DAY_MS);
    return runAsSystem(async () => {
      const rateLimit = await this.prisma.rateLimitHit.deleteMany({
        where: { hour: { lt: limit } },
      });
      const csp = await this.prisma.cspViolation.deleteMany({
        where: { lastSeenAt: { lt: limit } },
      });
      const cron = await this.prisma.cronExecution.deleteMany({
        where: { scheduledFor: { lt: limit } },
      });
      return {
        rateLimitHits: rateLimit.count,
        cspViolations: csp.count,
        cronExecutions: cron.count,
      };
    });
  }
}
