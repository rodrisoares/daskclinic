import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StorageModule } from '../storage/storage.module';
import { ClinicSettingsController } from './clinic-settings.controller';
import { HoursService } from './hours.service';
import { LogoService } from './logo.service';
import { ParametersService } from './parameters.service';
import { PostalCodeService } from './postal-code.service';
import { ClinicProfileService } from './profile.service';

/** As configurações da clínica, do lado de quem a usa. */
@Module({
  imports: [AuthModule, StorageModule],
  controllers: [ClinicSettingsController],
  providers: [
    ClinicProfileService,
    LogoService,
    HoursService,
    ParametersService,
    PostalCodeService,
  ],
  exports: [ClinicProfileService, HoursService],
})
export class ClinicSettingsModule {}
