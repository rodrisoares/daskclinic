import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { PlatformOnly } from '../../../common/access/access.decorators';
import type { AuthSession, ClientInfo } from '../../auth/auth-types';
import { Client, CurrentAuth } from '../../auth/current-auth.decorator';
import { RateLimit } from '../../rate-limit/rate-limit.guard';
import { PLATFORM_LIMIT } from '../platform-limit';
import { ClinicActionsService } from './clinic-actions.service';
import { ClinicSupportService } from './clinic-support.service';
import {
  BlockClinicDto,
  ChangeAccessEmailDto,
  ChangeClinicSeatsDto,
  CreateClinicDto,
  ExtendTrialDto,
  ListClinicsDto,
  SupportAccessDto,
  UnblockClinicDto,
  UpdateHolderInviteDto,
} from './clinics.dto';
import {
  type ClinicDetail,
  type ClinicListView,
  ClinicsViewService,
} from './clinics-view.service';
import { NewClinicsService } from './new-clinics.service';

const Id = () => Param('id', ParseUUIDPipe);
const MemberId = () => Param('memberId', ParseUUIDPipe);

/** A clínica e o link do convite, que só aparece logo depois de criado. */
interface ClinicWithLink<Link = string> {
  clinic: ClinicDetail;
  inviteLink: Link;
}

/** As clínicas. O atendente vê, sem valores, e só o super admin muda. */
@Controller('platform/clinics')
@PlatformOnly('SUPER_ADMIN', 'ATTENDANT')
@RateLimit(PLATFORM_LIMIT)
export class ClinicsController {
  constructor(
    private readonly views: ClinicsViewService,
    private readonly newClinics: NewClinicsService,
    private readonly actions: ClinicActionsService,
    private readonly support: ClinicSupportService,
  ) {}

  @Get()
  list(
    @Query() query: ListClinicsDto,
    @CurrentAuth() auth: AuthSession,
  ): Promise<ClinicListView> {
    return this.views.list(auth, query);
  }

  @Get(':id')
  detail(
    @Id() id: string,
    @CurrentAuth() auth: AuthSession,
  ): Promise<ClinicDetail> {
    return this.views.detail(auth, id);
  }

  @Post()
  @HttpCode(200)
  @PlatformOnly('SUPER_ADMIN')
  async create(
    @Body() body: CreateClinicDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ClinicWithLink> {
    const { clinicId, inviteLink } = await this.newClinics.create(
      auth,
      body,
      client,
    );
    return { clinic: await this.views.detail(auth, clinicId), inviteLink };
  }

  @Post(':id/holder-invite/resend')
  @HttpCode(200)
  @PlatformOnly('SUPER_ADMIN')
  async resendInvite(
    @Id() id: string,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ClinicWithLink> {
    const inviteLink = await this.newClinics.resend(auth, id, client);
    return { clinic: await this.views.detail(auth, id), inviteLink };
  }

  /** Sem link quando só o nome mudou: o convite de antes continua valendo. */
  @Patch(':id/holder-invite')
  @PlatformOnly('SUPER_ADMIN')
  async updateInvite(
    @Id() id: string,
    @Body() body: UpdateHolderInviteDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ClinicWithLink<string | null>> {
    const inviteLink = await this.newClinics.update(auth, id, body, client);
    return { clinic: await this.views.detail(auth, id), inviteLink };
  }

  @Post(':id/block')
  @HttpCode(200)
  @PlatformOnly('SUPER_ADMIN')
  async block(
    @Id() id: string,
    @Body() body: BlockClinicDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ClinicDetail> {
    await this.actions.block(auth, id, body, client);
    return this.views.detail(auth, id);
  }

  @Post(':id/unblock')
  @HttpCode(200)
  @PlatformOnly('SUPER_ADMIN')
  async unblock(
    @Id() id: string,
    @Body() { note }: UnblockClinicDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ClinicDetail> {
    await this.actions.unblock(auth, id, note, client);
    return this.views.detail(auth, id);
  }

  @Post(':id/extend-trial')
  @HttpCode(200)
  @PlatformOnly('SUPER_ADMIN')
  async extendTrial(
    @Id() id: string,
    @Body() body: ExtendTrialDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ClinicDetail> {
    await this.actions.extendTrial(auth, id, body, client);
    return this.views.detail(auth, id);
  }

  @Post(':id/seats')
  @HttpCode(200)
  @PlatformOnly('SUPER_ADMIN')
  async changeSeats(
    @Id() id: string,
    @Body() body: ChangeClinicSeatsDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ClinicDetail> {
    await this.actions.changeSeats(auth, id, body, client);
    return this.views.detail(auth, id);
  }

  @Post(':id/members/:memberId/email')
  @HttpCode(200)
  @PlatformOnly('SUPER_ADMIN')
  async changeEmail(
    @Id() id: string,
    @MemberId() memberId: string,
    @Body() body: ChangeAccessEmailDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ClinicDetail> {
    await this.support.changeEmail(auth, id, memberId, body, client);
    return this.views.detail(auth, id);
  }

  @Post(':id/members/:memberId/two-factor/disable')
  @HttpCode(200)
  @PlatformOnly('SUPER_ADMIN')
  async disableTwoFactor(
    @Id() id: string,
    @MemberId() memberId: string,
    @Body() body: SupportAccessDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ClinicDetail> {
    await this.support.disableTwoFactor(auth, id, memberId, body, client);
    return this.views.detail(auth, id);
  }
}
