import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { RateLimitGuard } from './rate-limit.guard';
import { RateLimitHitsService } from './rate-limit-hits.service';
import { RateLimitService } from './rate-limit.service';

/**
 * O limite de tentativas, global: qualquer rota usa o `@RateLimit()`, e
 * qualquer serviço conta tentativas com o `RateLimitService`. O limite geral
 * por IP entra no `configureApp()`.
 */
@Global()
@Module({
  providers: [
    RateLimitHitsService,
    RateLimitService,
    { provide: APP_GUARD, useClass: RateLimitGuard },
  ],
  exports: [RateLimitService, RateLimitHitsService],
})
export class RateLimitModule {}
