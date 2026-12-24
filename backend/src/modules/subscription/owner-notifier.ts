import { Injectable } from '@nestjs/common';
import { runAsClinic } from '../../common/context/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { PLAN_LINK } from '../notifications/notification-types';
import { NotificationsService } from '../notifications/notifications.service';
import { noticeEmail, type NoticeText } from './subscription-texts';

/** Os avisos da assinatura: o sino dos donos e o e-mail de quem é titular. */
@Injectable()
export class OwnerNotifier {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly email: EmailService,
  ) {}

  async tell(
    clinicId: string,
    kind: string,
    text: NoticeText,
    /** Os outros donos também recebem no sino. */
    who: 'owners' | 'holder' = 'owners',
  ): Promise<void> {
    const owners = await runAsClinic(clinicId, () =>
      this.prisma.clinicMember.findMany({
        where: {
          clinicId,
          role: 'OWNER',
          isActive: true,
          ...(who === 'holder' && { isHolder: true }),
        },
        select: {
          userId: true,
          isHolder: true,
          user: { select: { email: true } },
        },
      }),
    );
    for (const { userId, isHolder, user } of owners) {
      await this.notifications.send(userId, [
        {
          clinicId,
          kind: `subscription.${kind}`,
          category: 'subscription',
          ...{ title: text.title, body: text.body },
          ...{ link: PLAN_LINK, screen: 'Meu plano' },
        },
      ]);
      if (isHolder) await this.email.send(noticeEmail(user.email, text));
    }
  }
}
