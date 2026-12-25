import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Put,
  Query,
  Res,
  type StreamableFile,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { RequirePermission } from '../../common/access/access.decorators';
import { imageResponse } from '../../common/images/image';
import {
  type ImageUpload,
  UploadedImage,
} from '../../common/images/image-upload';
import { ImageVersionDto } from '../auth/account/people-photo.controller';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { Client, CurrentAuth } from '../auth/current-auth.decorator';
import { RateLimit } from '../rate-limit/rate-limit.guard';
import {
  PostalCodeDto,
  SlugCheckDto,
  UpdateClinicHoursDto,
  UpdateClinicProfileDto,
  UpdateParametersDto,
} from './clinic-settings.dto';
import { type ClinicHoursView, HoursService } from './hours.service';
import { LogoService } from './logo.service';
import {
  type ClinicParametersView,
  ParametersService,
} from './parameters.service';
import {
  type PostalCodeAnswer,
  PostalCodeService,
} from './postal-code.service';
import {
  ClinicProfileService,
  type ClinicProfileView,
  type SlugStatus,
} from './profile.service';

/** Configurações da clínica: os dados, os horários e os parâmetros. Só donos. */
@Controller('clinic-settings')
@RequirePermission('clinic.settings')
@RateLimit({
  ...{ name: 'clinic-settings', limit: 60, windowSeconds: 60, by: 'user' },
})
export class ClinicSettingsController {
  constructor(
    private readonly profiles: ClinicProfileService,
    private readonly logos: LogoService,
    private readonly hours: HoursService,
    private readonly parameters: ParametersService,
    private readonly postalCodes: PostalCodeService,
  ) {}

  @Get('profile')
  profile(@CurrentAuth() auth: AuthSession): Promise<ClinicProfileView> {
    return this.profiles.view(auth);
  }

  @Patch('profile')
  updateProfile(
    @Body() body: UpdateClinicProfileDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ClinicProfileView> {
    return this.profiles.update(auth, body, client);
  }

  /** Enquanto a pessoa digita, para avisar antes de salvar. */
  @Get('slug-check')
  async checkSlug(
    @Query() { slug }: SlugCheckDto,
    @CurrentAuth() auth: AuthSession,
  ): Promise<{ status: SlugStatus }> {
    return { status: await this.profiles.checkSlug(auth, slug) };
  }

  @Get('postal-code/:cep')
  postalCode(@Param() { cep }: PostalCodeDto): Promise<PostalCodeAnswer> {
    return this.postalCodes.find(cep);
  }

  @Get('logo')
  async logo(
    @Query() { v }: ImageVersionDto,
    @CurrentAuth() auth: AuthSession,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<StreamableFile> {
    const { image, version } = await this.logos.read(auth);
    return imageResponse(reply, image, v === version);
  }

  @Put('logo')
  async setLogo(
    @UploadedImage() image: ImageUpload | null,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ClinicProfileView> {
    await this.logos.set(auth, image, client);
    return this.profiles.view(auth);
  }

  @Delete('logo')
  async removeLogo(
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ClinicProfileView> {
    await this.logos.remove(auth, client);
    return this.profiles.view(auth);
  }

  @Get('hours')
  openingHours(@CurrentAuth() auth: AuthSession): Promise<ClinicHoursView> {
    return this.hours.view(auth);
  }

  @Patch('hours')
  updateHours(
    @Body() body: UpdateClinicHoursDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ClinicHoursView> {
    return this.hours.update(auth, body, client);
  }

  @Get('parameters')
  viewParameters(
    @CurrentAuth() auth: AuthSession,
  ): Promise<ClinicParametersView> {
    return this.parameters.view(auth);
  }

  @Patch('parameters')
  updateParameters(
    @Body() body: UpdateParametersDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<ClinicParametersView> {
    return this.parameters.update(auth, body, client);
  }
}
