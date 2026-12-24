import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import {
  ClosedInSupport,
  RequirePermission,
  WorksInReadOnly,
} from '../../common/access/access.decorators';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { Client, CurrentAuth } from '../auth/current-auth.decorator';
import { RateLimit } from '../rate-limit/rate-limit.guard';
import { ChangeSeatsDto, TrialNoticeDto } from './subscription.dto';
import {
  SubscriptionService,
  type SubscriptionView,
} from './subscription.service';

/** Administração › Meu plano, e o quadro da assinatura no Início dos donos. */
@Controller('subscription')
@RequirePermission('clinic.subscription', 'VIEW')
@ClosedInSupport()
@RateLimit({ name: 'subscription', limit: 60, windowSeconds: 60, by: 'user' })
export class SubscriptionController {
  constructor(private readonly subscriptions: SubscriptionService) {}

  @Get()
  view(@CurrentAuth() auth: AuthSession): Promise<SubscriptionView> {
    return this.subscriptions.view(auth);
  }

  /** Em somente leitura, dá para diminuir e pagar menos. */
  @Post('seats')
  @HttpCode(200)
  @RequirePermission('clinic.seats')
  @WorksInReadOnly()
  changeSeats(
    @Body() body: ChangeSeatsDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<SubscriptionView> {
    return this.subscriptions.changeSeats(auth, body, client);
  }

  /** Dispensa o aviso do teste, ou o mostra de novo, só para quem pede. */
  @Post('trial-notice')
  @HttpCode(200)
  setTrialNotice(
    @Body() { dismissed }: TrialNoticeDto,
    @CurrentAuth() auth: AuthSession,
  ): Promise<SubscriptionView> {
    return this.subscriptions.setTrialNotice(auth, dismissed);
  }
}
