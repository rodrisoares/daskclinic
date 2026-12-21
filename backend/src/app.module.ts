import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { loggerParams } from './common/logging/logger-options';
import { ErrorLogModule } from './modules/error-log/error-log.module';
import { HealthModule } from './modules/health/health.module';
import { PrismaModule } from './prisma/prisma.module';

/** Módulo raiz da API. Cada área do sistema entra aqui como um módulo próprio. */
@Module({
  imports: [
    // As opções saem na montagem, e não no import: o `.env` já foi lido.
    LoggerModule.forRootAsync({ useFactory: () => loggerParams() }),
    PrismaModule,
    ErrorLogModule,
    HealthModule,
  ],
})
export class AppModule {}
