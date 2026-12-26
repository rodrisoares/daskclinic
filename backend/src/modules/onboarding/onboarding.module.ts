import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ClinicSettingsModule } from '../clinic-settings/clinic-settings.module';
import { ProfessionalsModule } from '../professionals/professionals.module';
import { ServicesModule } from '../services/services.module';
import { TeamModule } from '../team/team.module';
import { OnboardingController } from './onboarding.controller';
import { OnboardingService } from './onboarding.service';
import { OnboardingViewService } from './onboarding-view.service';

/** O passo a passo inicial da clínica nova. */
@Module({
  imports: [
    ...[AuthModule, ClinicSettingsModule, ServicesModule],
    ...[ProfessionalsModule, TeamModule],
  ],
  controllers: [OnboardingController],
  providers: [OnboardingService, OnboardingViewService],
})
export class OnboardingModule {}
