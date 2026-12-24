import { Module } from '@nestjs/common';
import { OwnerNotifierModule } from '../subscription/owner-notifier.module';
import { PriceChangesService } from './price-changes.service';
import { PricesController } from './prices.controller';
import { PricesService } from './prices.service';

@Module({
  imports: [OwnerNotifierModule],
  controllers: [PricesController],
  providers: [PricesService, PriceChangesService],
  exports: [PricesService, PriceChangesService],
})
export class PricesModule {}
