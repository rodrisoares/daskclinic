import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { InviteAcceptService } from './invite-accept.service';
import { InviteController } from './invite.controller';
import { InvitesService } from './invites.service';
import { OwnershipController } from './ownership.controller';
import { OwnershipService } from './ownership.service';
import { TeamController } from './team.controller';
import { TeamService } from './team.service';
import { TeamViewService } from './team-view.service';
import { TwoFactorRequirementService } from './two-factor-requirement.service';

/** A equipe da clínica: as pessoas, os convites, as vagas e a titularidade. */
@Module({
  imports: [AuthModule],
  controllers: [TeamController, InviteController, OwnershipController],
  providers: [
    TeamViewService,
    TeamService,
    InvitesService,
    InviteAcceptService,
    OwnershipService,
    TwoFactorRequirementService,
  ],
  exports: [TeamService, InvitesService],
})
export class TeamModule {}
