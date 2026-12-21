import { Global, Module } from '@nestjs/common';
import { ErrorLogService } from './error-log.service';

/**
 * O registro de erros, global: o filtro de erros grava por ele sem que cada
 * módulo o importe. A tela de erros do super admin entra aqui depois.
 */
@Global()
@Module({
  providers: [ErrorLogService],
  exports: [ErrorLogService],
})
export class ErrorLogModule {}
