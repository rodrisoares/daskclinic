import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CategoriesService } from './categories.service';
import { ServicesController } from './services.controller';
import { ServicesService } from './services.service';

/** O catálogo de serviços da clínica. */
@Module({
  imports: [AuthModule],
  controllers: [ServicesController],
  providers: [ServicesService, CategoriesService],
  exports: [ServicesService],
})
export class ServicesModule {}
