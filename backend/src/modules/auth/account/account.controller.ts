import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { LoggedIn } from '../../../common/access/access.decorators';
import {
  type ImageUpload,
  UploadedImage,
} from '../../../common/images/image-upload';
import { RateLimit } from '../../rate-limit/rate-limit.guard';
import { CodeDto } from '../auth.dto';
import type { AuthSession, ClientInfo } from '../auth-types';
import { Client, CurrentAuth } from '../current-auth.decorator';
import { type SessionView, sessionView } from '../session-view';
import { SessionService } from '../session.service';
import { TokenService } from '../token.service';
import {
  StartEmailChangeDto,
  UpdatePreferencesDto,
  UpdateProfileDto,
} from './account.dto';
import {
  EmailChangeService,
  type PendingEmailChange,
} from './email-change.service';
import { PhotoService } from './photo.service';
import { ProfileService } from './profile.service';

/** A própria conta: os dados, as preferências e o e-mail de acesso. */
@Controller('account')
@LoggedIn()
@RateLimit({ name: 'account', limit: 60, windowSeconds: 60, by: 'user' })
export class AccountController {
  constructor(
    private readonly profiles: ProfileService,
    private readonly photos: PhotoService,
    private readonly emails: EmailChangeService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
  ) {}

  @Patch('profile')
  async updateProfile(
    @Body() body: UpdateProfileDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<SessionView> {
    await this.profiles.update(auth, body, client);
    return this.view(auth);
  }

  @Patch('preferences')
  @HttpCode(204)
  async savePreferences(
    @Body() body: UpdatePreferencesDto,
    @CurrentAuth() auth: AuthSession,
  ): Promise<void> {
    await this.profiles.savePreferences(auth, body);
  }

  @Put('photo')
  async setPhoto(
    @UploadedImage() image: ImageUpload | null,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<SessionView> {
    await this.photos.set(auth, image, client);
    return this.view(auth);
  }

  @Delete('photo')
  async removePhoto(
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<SessionView> {
    await this.photos.remove(auth, client);
    return this.view(auth);
  }

  @Get('email-change')
  async emailChange(
    @CurrentAuth() auth: AuthSession,
  ): Promise<{ pending: PendingEmailChange | null }> {
    return { pending: await this.emails.pending(auth) };
  }

  @Post('email-change')
  @HttpCode(200)
  async startEmailChange(
    @Body() { newEmail, password }: StartEmailChangeDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<{ pending: PendingEmailChange }> {
    return {
      pending: await this.emails.start(auth, newEmail, password, client),
    };
  }

  @Post('email-change/resend')
  @HttpCode(200)
  async resendEmailCode(
    @CurrentAuth() auth: AuthSession,
  ): Promise<{ pending: PendingEmailChange }> {
    return { pending: await this.emails.resend(auth) };
  }

  @Post('email-change/confirm')
  @HttpCode(200)
  async confirmEmailChange(
    @Body() { code }: CodeDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<SessionView> {
    await this.emails.confirm(auth, code, client);
    return this.view(auth);
  }

  @Delete('email-change')
  @HttpCode(204)
  async cancelEmailChange(@CurrentAuth() auth: AuthSession): Promise<void> {
    await this.emails.cancel(auth);
  }

  /** A sessão lida de novo, já com o que mudou. */
  private async view({ sessionId, user }: AuthSession): Promise<SessionView> {
    return sessionView(
      await this.sessions.load({ sessionId, userId: user.id }),
      this.tokens.csrfToken(sessionId),
    );
  }
}
