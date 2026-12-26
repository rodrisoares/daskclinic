import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { RequirePermission } from '../../common/access/access.decorators';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { Client, CurrentAuth } from '../auth/current-auth.decorator';
import { RateLimit } from '../rate-limit/rate-limit.guard';
import { OwnProtocolDto } from '../professionals/professionals.dto';
import type { ServicesView, ServiceView } from './catalog-view';
import { CategoriesService } from './categories.service';
import {
  CreateServiceDto,
  RenameCategoriesDto,
  UpdateProtocolDto,
  UpdateServiceDto,
} from './services.dto';
import { ServicesService } from './services.service';

/** O catálogo de serviços e as categorias dele. Só donos. */
@Controller()
@RequirePermission('clinic.settings')
@RateLimit({ name: 'services', limit: 60, windowSeconds: 60, by: 'user' })
export class ServicesController {
  constructor(
    private readonly services: ServicesService,
    private readonly categories: CategoriesService,
  ) {}

  @Get('services')
  list(@CurrentAuth() auth: AuthSession): Promise<ServicesView> {
    return this.services.list(auth);
  }

  @Get('services/:id')
  view(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentAuth() auth: AuthSession,
  ): Promise<ServiceView> {
    return this.services.view(auth, id);
  }

  @Post('services')
  @HttpCode(200)
  create(
    @Body() body: CreateServiceDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ServiceView> {
    return this.services.create(auth, body, client);
  }

  @Patch('services/:id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateServiceDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ServiceView> {
    return this.services.update(auth, id, body, client);
  }

  /** A lista inteira, na ordem. */
  @Put('services/:id/protocol')
  updateProtocol(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateProtocolDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ServiceView> {
    return this.services.updateProtocol(auth, id, body, client);
  }

  @Put('services/:id/versions/:professionalId')
  updateVersion(
    @Param('id', ParseUUIDPipe) serviceId: string,
    @Param('professionalId', ParseUUIDPipe) professionalId: string,
    @Body() body: OwnProtocolDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ServiceView> {
    const ids = { serviceId, professionalId };
    return this.services.updateVersion(auth, ids, body, client);
  }

  @Patch('service-categories')
  async renameCategories(
    @Body() body: RenameCategoriesDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ServicesView> {
    await this.categories.rename(auth, body, client);
    return this.services.list(auth);
  }
}
