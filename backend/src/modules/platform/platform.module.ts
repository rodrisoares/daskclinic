import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { OwnerNotifierModule } from '../subscription/owner-notifier.module';
import { ClinicActionsService } from './clinics/clinic-actions.service';
import { ClinicHistory } from './clinics/clinic-history';
import { ClinicSupportService } from './clinics/clinic-support.service';
import { ClinicsController } from './clinics/clinics.controller';
import { ClinicsViewService } from './clinics/clinics-view.service';
import { HolderInviteLimiter } from './clinics/holder-invite-limiter';
import { NewClinicsService } from './clinics/new-clinics.service';
import { DocumentsController } from './documents/documents.controller';
import { DocumentsService } from './documents/documents.service';
import { PlatformPricesController } from './prices/platform-prices.controller';
import { PlatformPricesService } from './prices/platform-prices.service';

/** O painel da equipe da plataforma. */
@Module({
  imports: [AuthModule, OwnerNotifierModule],
  controllers: [
    ClinicsController,
    PlatformPricesController,
    DocumentsController,
  ],
  providers: [
    ClinicsViewService,
    ClinicHistory,
    ClinicActionsService,
    ClinicSupportService,
    NewClinicsService,
    HolderInviteLimiter,
    PlatformPricesService,
    DocumentsService,
  ],
})
export class PlatformModule {}
