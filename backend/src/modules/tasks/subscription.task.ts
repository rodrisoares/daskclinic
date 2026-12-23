import { Injectable, Logger } from '@nestjs/common';
import type { SubscriptionNoticeKind } from '@prisma/client';
import { endOfDay, localDate, localHour } from '../../common/utils/zoned-time';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../email/email.service';
import { PLAN_LINK } from '../notifications/notification-types';
import { NotificationsService } from '../notifications/notifications.service';
import { graceEnd, lockDate } from '../subscription/situation';
import { noticeEmail, noticeText } from '../subscription/subscription-texts';
import { forEachClinic } from './for-each-clinic';
import type { ScheduledTask } from './task';

/** Os avisos saem a partir desta hora, no relógio da clínica. */
export const NOTICE_HOUR = 8;

interface DueNotice {
  kind: SubscriptionNoticeKind;
  /** O último instante do teste ou da tolerância. */
  end: Date;
  because: 'TRIAL' | 'PAST_DUE';
}

interface NoticeSource {
  status: string;
  trialEndsAt: Date | null;
  pastDueSince: Date | null;
}

/** O aviso do dia, se houver. Um dia inteiro sem servidor o perde. */
export function dueNotice(
  { status, trialEndsAt, pastDueSince }: NoticeSource,
  timeZone: string,
  now: Date,
): DueNotice | null {
  if (localHour(now, timeZone) < NOTICE_HOUR) return null;
  const today = localDate(now, timeZone);
  const isToday = (end: Date, daysLater: number) =>
    localDate(endOfDay(end, timeZone, daysLater), timeZone) === today;
  if (status === 'TRIAL' && trialEndsAt) {
    const trial = { end: trialEndsAt, because: 'TRIAL' } as const;
    if (isToday(trialEndsAt, -3)) return { kind: 'TRIAL_3_DAYS', ...trial };
    if (isToday(trialEndsAt, -1)) return { kind: 'TRIAL_1_DAY', ...trial };
  }
  if (status !== 'READ_ONLY') return null;
  const end = pastDueSince ? graceEnd(pastDueSince, timeZone) : trialEndsAt;
  if (!end || !isToday(end, 1)) return null;
  return {
    ...{ kind: 'READ_ONLY', end },
    because: pastDueSince ? 'PAST_DUE' : 'TRIAL',
  };
}

/**
 * O fim do teste e da tolerância, e os avisos. A trava já vale na hora exata,
 * a cada pedido: aqui a situação só é gravada.
 */
@Injectable()
export class SubscriptionTask implements ScheduledTask {
  readonly name = 'subscription-situation';
  readonly schedule = { every: 'hour' } as const;
  private readonly logger = new Logger(SubscriptionTask.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly email: EmailService,
  ) {}

  async run(now: Date) {
    let locked = 0;
    let notices = 0;
    const clinics = await forEachClinic(
      this.prisma,
      this.logger,
      async (clinicId) => {
        if (await this.lock(clinicId, now)) locked += 1;
        if (await this.notify(clinicId, now)) notices += 1;
      },
    );
    return { clinics, locked, notices };
  }

  /** Grava a somente leitura de quem passou do prazo. */
  private async lock(clinicId: string, now: Date): Promise<boolean> {
    const clinic = await this.read(clinicId);
    const { subscription } = clinic;
    const end = lockDate(clinic);
    if (!subscription || !end || end >= now) return false;
    const { status, trialEndsAt, pastDueSince } = subscription;
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.subscription.updateMany({
        // Um pagamento ou uma prorrogação no meio vale mais.
        where: { clinicId, status, trialEndsAt, pastDueSince },
        data: {
          status: 'READ_ONLY',
          readOnlySince: new Date(end.getTime() + 1),
        },
      });
      if (count === 0) return false;
      await this.audit.record(
        tx,
        { clinicIds: [clinicId], platform: false },
        {
          action: 'clinic.read_only',
          actorId: null,
          entity: { type: 'Clinic', id: clinicId },
          details: { because: status },
          client: { ip: '', userAgent: '' },
        },
      );
      return true;
    });
  }

  private async notify(clinicId: string, now: Date): Promise<boolean> {
    const clinic = await this.read(clinicId);
    // Bloqueada, ninguém entra para ver o plano.
    if (!clinic.subscription || clinic.blockedAt) return false;
    const due = dueNotice(clinic.subscription, clinic.timezone, now);
    if (!due) return false;
    const notice = { clinicId, kind: due.kind, reference: due.end };
    const { count } = await this.prisma.subscriptionNotice.createMany({
      data: [notice],
      skipDuplicates: true,
    });
    if (count === 0) return false;
    try {
      await this.send(clinicId, clinic, due);
    } catch (err: unknown) {
      // Sem a marca, a próxima hora tenta de novo.
      await this.prisma.subscriptionNotice.deleteMany({ where: notice });
      throw err;
    }
    return true;
  }

  /** O sino de todos os donos, e o e-mail de quem é titular. */
  private async send(
    clinicId: string,
    clinic: { name: string; timezone: string },
    { kind, end, because }: DueNotice,
  ): Promise<void> {
    const text = noticeText(kind, clinic, end, because);
    const owners = await this.prisma.clinicMember.findMany({
      where: { clinicId, role: 'OWNER', isActive: true },
      select: {
        userId: true,
        isHolder: true,
        user: { select: { email: true } },
      },
    });
    for (const { userId, isHolder, user } of owners) {
      await this.notifications.send(userId, [
        {
          clinicId,
          kind: `subscription.${kind.toLowerCase()}`,
          category: 'subscription',
          ...{ title: text.title, body: text.body },
          ...{ link: PLAN_LINK, screen: 'Meu plano' },
        },
      ]);
      if (isHolder) await this.email.send(noticeEmail(user.email, text));
    }
  }

  private read(clinicId: string) {
    return this.prisma.clinic.findUniqueOrThrow({
      where: { id: clinicId },
      select: {
        name: true,
        timezone: true,
        blockedAt: true,
        subscription: {
          select: { status: true, trialEndsAt: true, pastDueSince: true },
        },
      },
    });
  }
}
