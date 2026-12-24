import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ClosedInSupport,
  RequirePermission,
} from '../../common/access/access.decorators';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { Client, CurrentAuth } from '../auth/current-auth.decorator';
import { RateLimit } from '../rate-limit/rate-limit.guard';
import { InvitesService } from './invites.service';
import {
  AttendanceDto,
  CreateMemberDto,
  IncreaseSeatsDto,
  InvitePersonDto,
  OwnPasswordDto,
  RoleDto,
  TempPasswordDto,
  TwoFactorRequirementDto,
  UpdateInviteDto,
  UpdateMemberDto,
} from './team.dto';
import { TeamService } from './team.service';
import { type TeamView, TeamViewService } from './team-view.service';
import { TwoFactorRequirementService } from './two-factor-requirement.service';

const Id = () => Param('id', ParseUUIDPipe);

/** Administração › Usuários. Cada ação devolve a equipe como ela ficou. */
@Controller('team')
@RequirePermission('clinic.users')
@RateLimit({ name: 'team', limit: 60, windowSeconds: 60, by: 'user' })
export class TeamController {
  constructor(
    private readonly views: TeamViewService,
    private readonly team: TeamService,
    private readonly invites: InvitesService,
    private readonly requirements: TwoFactorRequirementService,
  ) {}

  @Get()
  view(@CurrentAuth() auth: AuthSession): Promise<TeamView> {
    return this.views.view(auth);
  }

  @Post('invites')
  @HttpCode(200)
  async invite(
    @Body() body: InvitePersonDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TeamView> {
    await this.invites.create(auth, body, client);
    return this.views.view(auth);
  }

  @Post('invites/:id/resend')
  @HttpCode(200)
  async resend(
    @Id() id: string,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TeamView> {
    await this.invites.resend(auth, id, client);
    return this.views.view(auth);
  }

  @Patch('invites/:id')
  async updateInvite(
    @Id() id: string,
    @Body() body: UpdateInviteDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TeamView> {
    await this.invites.update(auth, id, body, client);
    return this.views.view(auth);
  }

  @Delete('invites/:id')
  async cancelInvite(
    @Id() id: string,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TeamView> {
    await this.invites.cancel(auth, id, client);
    return this.views.view(auth);
  }

  @Post('members')
  @HttpCode(200)
  @ClosedInSupport()
  async create(
    @Body() body: CreateMemberDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TeamView> {
    await this.team.create(auth, body, client);
    return this.views.view(auth);
  }

  @Patch('members/:id')
  async update(
    @Id() id: string,
    @Body() body: UpdateMemberDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TeamView> {
    await this.team.update(auth, id, body, client);
    return this.views.view(auth);
  }

  @Delete('members/:id/email-change')
  @ClosedInSupport()
  async cancelEmailChange(
    @Id() id: string,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TeamView> {
    await this.team.cancelEmailChange(auth, id, client);
    return this.views.view(auth);
  }

  @Post('members/:id/temp-password')
  @HttpCode(200)
  @ClosedInSupport()
  async setTempPassword(
    @Id() id: string,
    @Body() { tempPassword }: TempPasswordDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TeamView> {
    await this.team.setTempPassword(auth, id, tempPassword, client);
    return this.views.view(auth);
  }

  @Post('members/:id/role')
  @HttpCode(200)
  async changeRole(
    @Id() id: string,
    @Body() { role }: RoleDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TeamView> {
    await this.team.changeRole(auth, id, role, client);
    return this.views.view(auth);
  }

  @Post('members/:id/deactivate')
  @HttpCode(200)
  async deactivate(
    @Id() id: string,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TeamView> {
    await this.team.deactivate(auth, id, client);
    return this.views.view(auth);
  }

  @Post('members/:id/reactivate')
  @HttpCode(200)
  async reactivate(
    @Id() id: string,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TeamView> {
    await this.team.reactivate(auth, id, client);
    return this.views.view(auth);
  }

  @Post('members/:id/two-factor/disable')
  @HttpCode(200)
  @ClosedInSupport()
  @RequirePermission('clinic.reset-two-factor')
  async disableTwoFactor(
    @Id() id: string,
    @Body() { password }: OwnPasswordDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TeamView> {
    await this.team.disableTwoFactor(auth, id, password, client);
    return this.views.view(auth);
  }

  /** Exigir o 2FA de um papel, ou deixar de exigir. */
  @Post('two-factor-requirement')
  @HttpCode(200)
  @ClosedInSupport()
  @RequirePermission('clinic.require-two-factor')
  async requireTwoFactor(
    @Body() body: TwoFactorRequirementDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TeamView> {
    await this.requirements.set(auth, body, client);
    return this.views.view(auth);
  }

  @Post('attendance')
  @HttpCode(200)
  @ClosedInSupport()
  async setAttendance(
    @Body() { alsoAttends }: AttendanceDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TeamView> {
    await this.team.setAttendance(auth, alsoAttends, client);
    return this.views.view(auth);
  }

  @Post('seats')
  @HttpCode(200)
  @ClosedInSupport()
  @RequirePermission('clinic.seats')
  async increaseSeats(
    @Body() { seats }: IncreaseSeatsDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TeamView> {
    await this.team.increaseSeats(auth, seats, client);
    return this.views.view(auth);
  }
}
