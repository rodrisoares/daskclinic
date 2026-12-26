import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { RequirePermission } from '../../common/access/access.decorators';
import {
  type ImageUpload,
  UploadedImage,
} from '../../common/images/image-upload';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { Client, CurrentAuth } from '../auth/current-auth.decorator';
import { RateLimit } from '../rate-limit/rate-limit.guard';
import {
  mine,
  MyProfessionalService,
  type MyProfessionalView,
} from './my-professional.service';
import { ProfessionalPhotoService } from './professional-photo.service';
import {
  CheckProtocolDto,
  OwnProtocolDto,
  UpdateMyProfessionalDto,
} from './professionals.dto';
import { ProfessionalsService } from './professionals.service';

/** O perfil profissional, a grade e os protocolos de quem atende. */
@Controller('my-professional')
@RequirePermission('clinic.professional-profile')
@RateLimit({
  ...{ name: 'my-professional', limit: 60, windowSeconds: 60, by: 'user' },
})
export class MyProfessionalController {
  constructor(
    private readonly me: MyProfessionalService,
    private readonly professionals: ProfessionalsService,
    private readonly photos: ProfessionalPhotoService,
  ) {}

  @Get()
  view(@CurrentAuth() auth: AuthSession): Promise<MyProfessionalView> {
    return this.me.view(auth);
  }

  @Patch()
  async update(
    @Body() body: UpdateMyProfessionalDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<MyProfessionalView> {
    await this.professionals.update(auth, mine(auth), body, client);
    return this.me.view(auth);
  }

  @Put('photo')
  async setPhoto(
    @UploadedImage() image: ImageUpload | null,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<MyProfessionalView> {
    await this.photos.set(auth, mine(auth), image, client);
    return this.me.view(auth);
  }

  @Delete('photo')
  async removePhoto(
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<MyProfessionalView> {
    await this.photos.remove(auth, mine(auth), client);
    return this.me.view(auth);
  }

  @Put('protocols/:serviceId')
  @RequirePermission('clinic.own-protocol')
  writeProtocol(
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
    @Body() body: OwnProtocolDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<MyProfessionalView> {
    return this.me.write(auth, serviceId, body, client);
  }

  /** "Marcar como conferida": a versão fica como está. */
  @Post('protocols/:serviceId/check')
  @HttpCode(200)
  @RequirePermission('clinic.own-protocol')
  checkProtocol(
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
    @Body() body: CheckProtocolDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<MyProfessionalView> {
    return this.me.check(auth, serviceId, body, client);
  }

  /** "Voltar a usar o da clínica". */
  @Delete('protocols/:serviceId')
  @RequirePermission('clinic.own-protocol')
  removeProtocol(
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<MyProfessionalView> {
    return this.me.remove(auth, serviceId, client);
  }
}
