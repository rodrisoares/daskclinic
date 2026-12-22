import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { LoggedIn } from '../../../common/access/access.decorators';
import { RateLimit } from '../../rate-limit/rate-limit.guard';
import { CodeDto, ConfirmTwoFactorDto, StartTwoFactorDto } from '../auth.dto';
import type { AuthSession, ClientInfo } from '../auth-types';
import { Client, CurrentAuth } from '../current-auth.decorator';
import {
  TwoFactorService,
  type TwoFactorSetup,
  type TwoFactorStatus,
} from './two-factor.service';

/** A verificação em duas etapas da própria conta. */
@Controller('auth/two-factor')
@RateLimit({ name: 'two-factor', limit: 30, windowSeconds: 60, by: 'user' })
export class TwoFactorController {
  constructor(private readonly twoFactor: TwoFactorService) {}

  @Get()
  @LoggedIn('SETUP_TWO_FACTOR')
  status(@CurrentAuth() auth: AuthSession): Promise<TwoFactorStatus> {
    return this.twoFactor.status(auth.user.id);
  }

  @Post('setup')
  @HttpCode(200)
  @LoggedIn('SETUP_TWO_FACTOR')
  setup(
    @Body() { password }: StartTwoFactorDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<TwoFactorSetup> {
    return this.twoFactor.startSetup(auth, password, client);
  }

  @Post('enable')
  @HttpCode(200)
  @LoggedIn('SETUP_TWO_FACTOR')
  enable(
    @Body() { code }: CodeDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<{ recoveryCodes: string[] }> {
    return this.twoFactor.enable(auth, code, client);
  }

  @Post('disable')
  @HttpCode(204)
  @LoggedIn()
  async disable(
    @Body() proof: ConfirmTwoFactorDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<void> {
    await this.twoFactor.disable(auth, proof, client);
  }

  @Post('recovery-codes')
  @HttpCode(200)
  @LoggedIn()
  recoveryCodes(
    @Body() proof: ConfirmTwoFactorDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<{ recoveryCodes: string[] }> {
    return this.twoFactor.regenerateRecoveryCodes(auth, proof, client);
  }
}
