import { Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { Public } from '../../../common/access/access.decorators';
import { RateLimit } from '../../rate-limit/rate-limit.guard';
import { ResetTokenDto } from '../auth.dto';
import { setDeviceCookie, setSessionCookies } from '../auth-cookies';
import type { ClientInfo } from '../auth-types';
import { Client } from '../current-auth.decorator';
import { SessionService } from '../session.service';
import { type SessionView, sessionView } from '../session-view';
import { TokenService } from '../token.service';
import {
  ConfirmSignupDto,
  ConfirmSignupLinkDto,
  SignupTicketDto,
  StartSignupDto,
} from './signup.dto';
import {
  type OpenedClinic,
  type SignupOptions,
  SignupService,
  type SignupView,
} from './signup.service';

export interface SignupConfirmed {
  session: SessionView;
  trialEndsAt: Date;
}

/** O cadastro da clínica, até a pessoa entrar nela. */
@Controller('auth/signup')
export class SignupController {
  constructor(
    private readonly signups: SignupService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
  ) {}

  @Get()
  @Public()
  options(@Client() client: ClientInfo): Promise<SignupOptions> {
    return this.signups.options(client);
  }

  @Post()
  @HttpCode(200)
  @Public()
  @RateLimit({ name: 'signup', limit: 10, windowSeconds: 60 })
  start(
    @Body() { captchaToken, ...input }: StartSignupDto,
    @Client() client: ClientInfo,
  ): Promise<SignupView> {
    return this.signups.start(input, captchaToken, client);
  }

  /** Para a tela do código que foi recarregada. */
  @Post('status')
  @HttpCode(200)
  @Public()
  status(@Body() { ticket }: SignupTicketDto): Promise<SignupView> {
    return this.signups.status(ticket);
  }

  @Post('resend')
  @HttpCode(200)
  @Public()
  resend(@Body() { ticket }: SignupTicketDto): Promise<SignupView> {
    return this.signups.resend(ticket);
  }

  @Post('confirm')
  @HttpCode(200)
  @Public()
  @RateLimit({ name: 'signup-confirm', limit: 30, windowSeconds: 60 })
  async confirm(
    @Body() { ticket, code }: ConfirmSignupDto,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<SignupConfirmed> {
    const opened = await this.signups.confirmByCode(ticket, code, client);
    return this.enter(opened, client, reply);
  }

  @Post('link/preview')
  @HttpCode(200)
  @Public()
  linkPreview(
    @Body() { token }: ResetTokenDto,
  ): Promise<{ email: string; clinicName: string }> {
    return this.signups.linkPreview(token);
  }

  @Post('link')
  @HttpCode(200)
  @Public()
  @RateLimit({ name: 'signup-link', limit: 10, windowSeconds: 60 })
  async confirmLink(
    @Body() { token, password }: ConfirmSignupLinkDto,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<SignupConfirmed> {
    const opened = await this.signups.confirmByLink(token, password, client);
    return this.enter(opened, client, reply);
  }

  private async enter(
    { tokens, trialEndsAt, ...claims }: OpenedClinic,
    client: ClientInfo,
    reply: FastifyReply,
  ): Promise<SignupConfirmed> {
    setSessionCookies(reply, tokens);
    setDeviceCookie(reply, client.deviceId);
    const auth = await this.sessions.load(claims);
    return {
      session: sessionView(auth, this.tokens.csrfToken(claims.sessionId)),
      trialEndsAt,
    };
  }
}
