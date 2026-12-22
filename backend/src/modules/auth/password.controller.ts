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
import { PasswordService } from './password.service';

const RESET_LIMIT = { name: 'password-reset', limit: 20, windowSeconds: 60 };

/** A senha: pedir o link, criar outra por ele e trocar por dentro. */
@Controller('auth/password')
export class PasswordController {
  constructor(private readonly passwords: PasswordService) {}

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

  @Post('change')
  @HttpCode(204)
  @LoggedIn('CHANGE_PASSWORD')
  async change(
    @Body() { currentPassword, newPassword }: ChangePasswordDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<void> {
    await this.passwords.change(auth, currentPassword, newPassword, client);
  }
}
