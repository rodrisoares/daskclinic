import { Injectable, Logger } from '@nestjs/common';
import { inBackground } from '../../../common/utils/in-background';
import { dayMonth } from '../../../common/utils/zoned-time';
import { platformClinicLink } from '../../notifications/notification-types';
import { NotificationsService } from '../../notifications/notifications.service';
import { PriceChangesService } from '../../prices/price-changes.service';

export interface NewClinic {
  id: string;
  name: string;
  timezone: string;
  trialEndsAt: Date;
}

/**
 * O teste de uma clínica começou, pelo site ou pelo convite do super admin: o
 * sino da plataforma avisa, e a clínica fica sabendo de um preço já marcado.
 */
@Injectable()
export class NewClinicNotifier {
  private readonly logger = new Logger(NewClinicNotifier.name);

  constructor(
    private readonly notifications: NotificationsService,
    private readonly priceChanges: PriceChangesService,
  ) {}

  tell({ id, name, timezone, trialEndsAt }: NewClinic): void {
    inBackground(this.logger, 'aviso de clínica nova', () =>
      this.notifications.sendToSuperAdmins({
        kind: 'clinics.created',
        category: 'clinics',
        title: 'Nova clínica cadastrada',
        body: `${name} · em teste até ${dayMonth(trialEndsAt, timezone)}.`,
        link: platformClinicLink(id),
        screen: 'Clínicas',
      }),
    );
    inBackground(this.logger, 'aviso do preço marcado', async () => {
      const count = await this.priceChanges.schedule(new Date(), id);
      if (count > 0) await this.priceChanges.notify();
    });
  }
}
