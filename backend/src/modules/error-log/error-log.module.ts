import { Global, Module } from '@nestjs/common';
import { ClientErrorsController } from './client-errors.controller';
import { ErrorLogService } from './error-log.service';

/**
 * O registro de erros, global: o filtro de erros grava por ele sem que cada
 * módulo o importe. Os erros do front entram pelo `POST /api/client-errors`. A tela de erros do super admin entra aqui depois.
 */
@Global()
@Module({
  controllers: [ClientErrorsController],
  providers: [ErrorLogService],
  exports: [ErrorLogService],
})
export class ErrorLogModule {}
