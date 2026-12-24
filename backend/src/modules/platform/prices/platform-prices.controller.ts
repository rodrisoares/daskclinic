import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { PlatformOnly } from '../../../common/access/access.decorators';
import type { AuthSession, ClientInfo } from '../../auth/auth-types';
import { Client, CurrentAuth } from '../../auth/current-auth.decorator';
import { RateLimit } from '../../rate-limit/rate-limit.guard';
import { OwnPasswordDto } from '../../team/team.dto';
import { PLATFORM_LIMIT } from '../platform-limit';
import { CreatePricesDto } from './platform-prices.dto';
import {
  PlatformPricesService,
  type PlatformPricesView,
} from './platform-prices.service';

/** Planos e preços. Cada ação devolve os preços como eles ficaram. */
@Controller('platform/prices')
@PlatformOnly('SUPER_ADMIN')
@RateLimit(PLATFORM_LIMIT)
export class PlatformPricesController {
  constructor(private readonly prices: PlatformPricesService) {}

  @Get()
  view(): Promise<PlatformPricesView> {
    return this.prices.view();
  }

  @Post()
  @HttpCode(200)
  async create(
    @Body() body: CreatePricesDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<PlatformPricesView> {
    await this.prices.create(auth, body, client);
    return this.prices.view();
  }

  @Post(':id/cancel')
  @HttpCode(200)
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { password }: OwnPasswordDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<PlatformPricesView> {
    await this.prices.cancel(auth, id, password, client);
    return this.prices.view();
  }
}
