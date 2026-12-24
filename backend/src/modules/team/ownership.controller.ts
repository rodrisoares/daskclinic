import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ClosedInSupport,
  RequirePermission,
} from '../../common/access/access.decorators';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { Client, CurrentAuth } from '../auth/current-auth.decorator';
import { RateLimit } from '../rate-limit/rate-limit.guard';
import { OwnershipService, type OwnershipView } from './ownership.service';
import { OwnPasswordDto, RequestOwnershipDto } from './team.dto';

const Id = () => Param('id', ParseUUIDPipe);

/**
 * Administração › Transferir a titularidade. Todo dono vê a tela: quem recebe o
 * pedido responde por ela. Pedir é só de quem é titular, e cancelar, de quem
 * pediu.
 */
@Controller('ownership')
@RequirePermission('clinic.users')
@ClosedInSupport()
@RateLimit({ name: 'ownership', limit: 60, windowSeconds: 60, by: 'user' })
export class OwnershipController {
  constructor(private readonly ownership: OwnershipService) {}

  @Get()
  view(@CurrentAuth() auth: AuthSession): Promise<OwnershipView> {
    return this.ownership.view(auth);
  }

  @Post('requests')
  @HttpCode(200)
  @RequirePermission('clinic.transfer-ownership')
  request(
    @Body() body: RequestOwnershipDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<OwnershipView> {
    return this.ownership.request(auth, body, client);
  }

  /** Já aceito, quem pediu não é mais titular e lê que o pedido se fechou. */
  @Post('requests/:id/cancel')
  @HttpCode(200)
  cancel(
    @Id() id: string,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<OwnershipView> {
    return this.ownership.cancel(auth, id, client);
  }

  @Post('requests/:id/accept')
  @HttpCode(200)
  accept(
    @Id() id: string,
    @Body() { password }: OwnPasswordDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<OwnershipView> {
    return this.ownership.accept(auth, id, password, client);
  }

  @Post('requests/:id/decline')
  @HttpCode(200)
  decline(
    @Id() id: string,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<OwnershipView> {
    return this.ownership.decline(auth, id, client);
  }
}
