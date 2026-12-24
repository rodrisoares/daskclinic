import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import {
  SupportAccessController,
  SupportEntryController,
} from './support-access.controller';
import { SupportAccessService } from './support-access.service';

/**
 * O acesso de suporte. O `SupportAccessStore` fica no `AuthModule`: a sessão
 * precisa dele a cada pedido.
 */
@Module({
  imports: [AuthModule],
  controllers: [SupportEntryController, SupportAccessController],
  providers: [SupportAccessService],
})
export class SupportAccessModule {}
