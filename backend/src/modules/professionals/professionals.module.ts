import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StorageModule } from '../storage/storage.module';
import { MyProfessionalController } from './my-professional.controller';
import { MyProfessionalService } from './my-professional.service';
import { ProfessionalPhotoService } from './professional-photo.service';
import {
  ProfessionalPhotoController,
  ProfessionalsController,
} from './professionals.controller';
import { ProfessionalsService } from './professionals.service';

/** Quem atende: o perfil, a grade, os serviços e a versão do protocolo. */
@Module({
  imports: [AuthModule, StorageModule],
  controllers: [
    ProfessionalsController,
    ProfessionalPhotoController,
    MyProfessionalController,
  ],
  providers: [
    ProfessionalsService,
    ProfessionalPhotoService,
    MyProfessionalService,
  ],
  exports: [ProfessionalsService],
})
export class ProfessionalsModule {}
