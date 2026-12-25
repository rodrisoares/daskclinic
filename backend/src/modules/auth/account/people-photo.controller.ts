import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Res,
  type StreamableFile,
} from '@nestjs/common';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import type { FastifyReply } from 'fastify';
import { LoggedIn } from '../../../common/access/access.decorators';
import { imageResponse } from '../../../common/images/image';
import { PhotoService } from './photo.service';

/** A versão no endereço, para o navegador guardar a imagem. */
export class ImageVersionDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  v?: string;
}

/**
 * As fotos das pessoas que quem pede enxerga. Vale também com um passo
 * pendente: as telas da entrada mostram a foto da própria pessoa.
 */
@Controller('people')
export class PeoplePhotoController {
  constructor(private readonly photos: PhotoService) {}

  @Get(':userId/photo')
  @LoggedIn(
    ...(['CHANGE_PASSWORD', 'SETUP_TWO_FACTOR', 'ACCEPT_LEGAL'] as const),
    ...(['CLINIC_BLOCKED', 'SUPPORT_TIME_UP', 'SUPPORT_ENDED'] as const),
  )
  async photo(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Query() { v }: ImageVersionDto,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<StreamableFile> {
    const { image, version } = await this.photos.read(userId);
    return imageResponse(reply, image, v === version);
  }
}
