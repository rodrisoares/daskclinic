import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { InviteAcceptService } from './invite-accept.service';
import { InviteController } from './invite.controller';
import { InvitesService } from './invites.service';
import { TeamController } from './team.controller';
import { TeamService } from './team.service';
import { TeamViewService } from './team-view.service';

/** A equipe da clínica: as pessoas, os convites e as vagas. */
@Module({
  imports: [AuthModule],
  controllers: [TeamController, InviteController],
  providers: [
    TeamViewService,
    TeamService,
    InvitesService,
    InviteAcceptService,
  ],
})
export class TeamModule {}
