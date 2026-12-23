import { Body, Controller, HttpCode, Post, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { Public } from '../../common/access/access.decorators';
import type { LoginResponse } from '../auth/auth.controller';
import { setDeviceCookie, setSessionCookies } from '../auth/auth-cookies';
import type { ClientInfo } from '../auth/auth-types';
import { Client } from '../auth/current-auth.decorator';
import type { OpenedSession } from '../auth/login.service';
import { sessionView } from '../auth/session-view';
import { SessionService } from '../auth/session.service';
import { TokenService } from '../auth/token.service';
import { RateLimit } from '../rate-limit/rate-limit.guard';
import {
  InviteAcceptService,
  type InvitePreview,
} from './invite-accept.service';
import {
  AcceptInviteDto,
  AcceptWithAccountDto,
  AcceptWithCodeDto,
  InviteTokenDto,
} from './team.dto';

/** A página do convite, aberta pelo link do e-mail. */
@Controller('auth/invite')
@Public()
export class InviteController {
  constructor(
    private readonly invites: InviteAcceptService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
  ) {}

  @Post('preview')
  @HttpCode(200)
  preview(@Body() { token }: InviteTokenDto): Promise<InvitePreview> {
    return this.invites.preview(token);
  }

  @Post('accept')
  @HttpCode(200)
  @RateLimit({ name: 'invite-accept', limit: 10, windowSeconds: 60 })
  async accept(
    @Body() body: AcceptInviteDto,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<LoginResponse> {
    return this.enter(await this.invites.accept(body, client), client, reply);
  }

  @Post('accept-with-account')
  @HttpCode(200)
  @RateLimit({ name: 'login', limit: 30, windowSeconds: 60 })
  async acceptWithAccount(
    @Body() body: AcceptWithAccountDto,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<LoginResponse> {
    const result = await this.invites.acceptWithAccount(body, client);
    if (result.kind === 'two-factor') {
      const { ticket, expiresInSeconds } = result;
      return { status: 'TWO_FACTOR', ticket, expiresInSeconds };
    }
    return this.enter(result, client, reply);
  }

  @Post('accept-with-code')
  @HttpCode(200)
  @RateLimit({ name: 'login-code', limit: 30, windowSeconds: 60 })
  async acceptWithCode(
    @Body() body: AcceptWithCodeDto,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<LoginResponse> {
    return this.enter(
      await this.invites.acceptWithCode(body, client),
      client,
      reply,
    );
  }

  @Post('decline')
  @HttpCode(204)
  decline(
    @Body() { token }: InviteTokenDto,
    @Client() client: ClientInfo,
  ): Promise<void> {
    return this.invites.decline(token, client);
  }

  @Post('request-new')
  @HttpCode(204)
  requestNew(
    @Body() { token }: InviteTokenDto,
    @Client() client: ClientInfo,
  ): Promise<void> {
    return this.invites.requestNew(token, client);
  }

  private async enter(
    { tokens, userId, sessionId }: OpenedSession,
    client: ClientInfo,
    reply: FastifyReply,
  ): Promise<LoginResponse> {
    setSessionCookies(reply, tokens);
    setDeviceCookie(reply, client.deviceId);
    return {
      status: 'SIGNED_IN',
      session: sessionView(
        await this.sessions.load({ userId, sessionId }),
        this.tokens.csrfToken(sessionId),
      ),
    };
  }
}
