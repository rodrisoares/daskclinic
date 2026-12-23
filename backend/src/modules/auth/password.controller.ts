import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { LoggedIn, Public } from '../../common/access/access.decorators';
import { RateLimit } from '../rate-limit/rate-limit.guard';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  ResetTokenDto,
} from './auth.dto';
import type { AuthSession, ClientInfo } from './auth-types';
import { Client, CurrentAuth } from './current-auth.decorator';
import { NotMeService, type UnknownAccess } from './not-me.service';
import { PasswordService } from './password.service';

const RESET_LIMIT = { name: 'password-reset', limit: 20, windowSeconds: 60 };

/** A senha: pedir o link, criar outra por ele, trocar por dentro e bloquear. */
@Controller('auth/password')
export class PasswordController {
  constructor(
    private readonly passwords: PasswordService,
    private readonly notMe: NotMeService,
  ) {}

  @Post('forgot')
  @HttpCode(200)
  @Public()
  @RateLimit({ name: 'password-forgot', limit: 10, windowSeconds: 60 })
  forgot(@Body() { email }: ForgotPasswordDto): {
    retryInSeconds: number;
    requestsLeft: number;
  } {
    return this.passwords.requestReset(email);
  }

  @Post('reset/preview')
  @HttpCode(200)
  @Public()
  @RateLimit(RESET_LIMIT)
  preview(@Body() { token }: ResetTokenDto): Promise<{ email: string }> {
    return this.passwords.previewReset(token);
  }

  @Post('reset')
  @HttpCode(204)
  @Public()
  @RateLimit(RESET_LIMIT)
  async reset(
    @Body() { token, newPassword }: ResetPasswordDto,
    @Client() client: ClientInfo,
  ): Promise<void> {
    await this.passwords.reset(token, newPassword, client);
  }

  /** O acesso que o link "não fui eu" mostra. Ainda não muda nada. */
  @Post('not-me/preview')
  @HttpCode(200)
  @Public()
  @RateLimit(RESET_LIMIT)
  previewNotMe(@Body() { token }: ResetTokenDto): Promise<UnknownAccess> {
    return this.notMe.preview(token);
  }

  @Post('not-me')
  @HttpCode(200)
  @Public()
  @RateLimit(RESET_LIMIT)
  confirmNotMe(
    @Body() { token }: ResetTokenDto,
    @Client() client: ClientInfo,
  ): Promise<{ resetToken: string | null }> {
    return this.notMe.confirm(token, client);
  }

  @Post('change')
  @HttpCode(204)
  @LoggedIn('CHANGE_PASSWORD')
  async change(
    @Body() { signOutOthers = true, ...body }: ChangePasswordDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<void> {
    await this.passwords.change(auth, { ...body, signOutOthers }, client);
  }
}
