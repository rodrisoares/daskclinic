import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import {
  ClosedInSupport,
  RequirePermission,
} from '../../common/access/access.decorators';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { Client, CurrentAuth } from '../auth/current-auth.decorator';
import { UpdateClinicProfileDto } from '../clinic-settings/clinic-settings.dto';
import { RateLimit } from '../rate-limit/rate-limit.guard';
import {
  AttendingDto,
  ClinicTypeDto,
  OnboardingHoursDto,
  OnboardingInvitesDto,
  OnboardingServicesDto,
} from './onboarding.dto';
import { OnboardingService } from './onboarding.service';
import {
  type OnboardingView,
  OnboardingViewService,
} from './onboarding-view.service';

/**
 * O passo a passo inicial, só de quem é titular: ele mexe nas vagas. Cada passo
 * salva na hora e responde a tela inteira.
 */
@Controller('onboarding')
@RequirePermission('clinic.seats')
@ClosedInSupport()
@RateLimit({ name: 'onboarding', limit: 60, windowSeconds: 60, by: 'user' })
export class OnboardingController {
  constructor(
    private readonly onboarding: OnboardingService,
    private readonly views: OnboardingViewService,
  ) {}

  @Get()
  view(@CurrentAuth() auth: AuthSession): Promise<OnboardingView> {
    return this.views.view(auth);
  }

  @Put('type')
  async setType(
    @Body() body: ClinicTypeDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<OnboardingView> {
    await this.onboarding.setClinic(auth, body, 2, client);
    return this.views.view(auth);
  }

  @Put('clinic')
  async setClinic(
    @Body() body: UpdateClinicProfileDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<OnboardingView> {
    await this.onboarding.setClinic(auth, body, 3, client);
    return this.views.view(auth);
  }

  @Put('hours')
  async setHours(
    @Body() body: OnboardingHoursDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<OnboardingView> {
    await this.onboarding.setHours(auth, body, client);
    return this.views.view(auth);
  }

  @Put('attending')
  async setAttending(
    @Body() body: AttendingDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<OnboardingView> {
    await this.onboarding.setAttending(auth, body, client);
    return this.views.view(auth);
  }

  @Put('services')
  async setServices(
    @Body() body: OnboardingServicesDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<OnboardingView> {
    await this.onboarding.setServices(auth, body, client);
    return this.views.view(auth);
  }

  @Post('invites')
  @HttpCode(200)
  async invite(
    @Body() body: OnboardingInvitesDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<OnboardingView> {
    await this.onboarding.invite(auth, body, client);
    return this.views.view(auth);
  }

  /** Segue sem convidar ninguém agora. */
  @Post('skip-invites')
  @HttpCode(200)
  async skipInvites(
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<OnboardingView> {
    await this.onboarding.skipInvites(auth, client);
    return this.views.view(auth);
  }

  /** Repetir o pedido não muda nada. */
  @Post('complete')
  @HttpCode(200)
  async complete(
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<OnboardingView> {
    await this.onboarding.complete(auth, client);
    return this.views.view(auth);
  }
}
