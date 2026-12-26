import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  Query,
  Res,
  type StreamableFile,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import {
  LoggedIn,
  RequirePermission,
} from '../../common/access/access.decorators';
import { imageResponse } from '../../common/images/image';
import {
  type ImageUpload,
  UploadedImage,
} from '../../common/images/image-upload';
import { ImageVersionDto } from '../auth/account/people-photo.controller';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { Client, CurrentAuth } from '../auth/current-auth.decorator';
import { RateLimit } from '../rate-limit/rate-limit.guard';
import { ProfessionalPhotoService } from './professional-photo.service';
import { UpdateProfessionalDto } from './professionals.dto';
import {
  ProfessionalsService,
  type ProfessionalsView,
} from './professionals.service';

/** Quem atende, em Configurações. Só donos. */
@Controller('professionals')
@RequirePermission('clinic.settings')
@RateLimit({
  ...{ name: 'professionals', limit: 60, windowSeconds: 60, by: 'user' },
})
export class ProfessionalsController {
  constructor(
    private readonly professionals: ProfessionalsService,
    private readonly photos: ProfessionalPhotoService,
  ) {}

  @Get()
  view(@CurrentAuth() auth: AuthSession): Promise<ProfessionalsView> {
    return this.professionals.view(auth);
  }

  @Patch(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateProfessionalDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ProfessionalsView> {
    await this.professionals.update(auth, { id }, body, client);
    return this.professionals.view(auth);
  }

  @Put(':id/photo')
  async setPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedImage() image: ImageUpload | null,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ProfessionalsView> {
    await this.photos.set(auth, { id }, image, client);
    return this.professionals.view(auth);
  }

  @Delete(':id/photo')
  async removePhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ProfessionalsView> {
    await this.photos.remove(auth, { id }, client);
    return this.professionals.view(auth);
  }
}

/**
 * As fotos dos perfis, para qualquer pessoa da clínica: a agenda mostra várias
 * de uma vez, e elas não contam no limite das telas dos donos.
 */
@Controller('professionals')
export class ProfessionalPhotoController {
  constructor(private readonly photos: ProfessionalPhotoService) {}

  @Get(':id/photo')
  @LoggedIn()
  async photo(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() { v }: ImageVersionDto,
    @CurrentAuth() auth: AuthSession,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<StreamableFile> {
    const { image, version } = await this.photos.read(auth, id);
    return imageResponse(reply, image, v === version);
  }
}
