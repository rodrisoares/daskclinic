import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { PingController } from './ping.controller';

/** A saúde da API (`/api/health`, `/api/health/live`) e o ping (`/api/ping`). */
@Module({
  controllers: [HealthController, PingController],
  providers: [HealthService],
})
export class HealthModule {}
