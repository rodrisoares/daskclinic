import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  PlatformOnly,
  SupportOnly,
} from '../../common/access/access.decorators';
import { csrfSubject } from '../auth/access.guard';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { loggedIn } from '../auth/auth-types';
import { Client, CurrentAuth } from '../auth/current-auth.decorator';
import { type SessionView, sessionView } from '../auth/session-view';
import { SessionService } from '../auth/session.service';
import { TokenService } from '../auth/token.service';
import { PLATFORM_LIMIT } from '../platform/platform-limit';
import { RateLimit } from '../rate-limit/rate-limit.guard';
import { OwnPasswordDto } from '../team/team.dto';
import {
  StartSupportAccessDto,
  SupportHistoryDto,
  SwitchSupportAccessDto,
} from './support-access.dto';
import {
  type AccessHistoryView,
  type OngoingAccessView,
  SupportAccessService,
  type SupportPersonView,
} from './support-access.service';

/** Entrar numa clínica, e ver quem entrou. */
@Controller('platform')
@PlatformOnly('SUPER_ADMIN', 'ATTENDANT')
@RateLimit(PLATFORM_LIMIT)
export class SupportEntryController {
  constructor(
    private readonly support: SupportAccessService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
  ) {}

  @Get('support-access')
  ongoing(@CurrentAuth() auth: AuthSession): Promise<OngoingAccessView[]> {
    return this.support.ongoing(auth);
  }

  @Get('clinics/:id/support-access')
  history(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() { limit }: SupportHistoryDto,
  ): Promise<AccessHistoryView> {
    return this.support.history(id, limit);
  }

  /** Devolve a sessão, que passa a ser a da pessoa vista. */
  @Post('clinics/:id/support-access')
  @HttpCode(200)
  async start(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: StartSupportAccessDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<SessionView> {
    await this.support.start(auth, id, body, client);
    return currentSession(this.sessions, this.tokens, auth);
  }
}

/** Os botões da faixa, dentro do acesso. Cada um devolve a sessão como ficou. */
@Controller('support-access')
@SupportOnly()
@RateLimit({
  ...{ name: 'support-access', limit: 60, windowSeconds: 60, by: 'user' },
})
export class SupportAccessController {
  constructor(
    private readonly support: SupportAccessService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
  ) {}

  @Get('people')
  people(@CurrentAuth() auth: AuthSession): Promise<SupportPersonView[]> {
    return this.support.people(auth);
  }

  @Post('unlock')
  @HttpCode(200)
  async unlock(
    @Body() { password }: OwnPasswordDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<SessionView> {
    await this.support.unlock(auth, password, client);
    return currentSession(this.sessions, this.tokens, auth);
  }

  @Post('lock')
  @HttpCode(200)
  async lock(
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<SessionView> {
    await this.support.lock(auth, client);
    return currentSession(this.sessions, this.tokens, auth);
  }

  @Post('switch')
  @HttpCode(200)
  async switch(
    @Body() { memberId }: SwitchSupportAccessDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<SessionView> {
    await this.support.switchTo(auth, memberId, client);
    return currentSession(this.sessions, this.tokens, auth);
  }

  @Post('renew')
  @HttpCode(200)
  @SupportOnly('SUPPORT_TIME_UP')
  async renew(
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<SessionView> {
    await this.support.renew(auth, client);
    return currentSession(this.sessions, this.tokens, auth);
  }

  /** Também quando ele já terminou: é a tela dizendo que sabe. */
  @Post('end')
  @HttpCode(200)
  @SupportOnly('SUPPORT_TIME_UP', 'SUPPORT_ENDED')
  async end(
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<SessionView> {
    await this.support.end(auth, client);
    return currentSession(this.sessions, this.tokens, auth);
  }
}

async function currentSession(
  sessions: SessionService,
  tokens: TokenService,
  auth: AuthSession,
): Promise<SessionView> {
  const now = await sessions.load({
    userId: loggedIn(auth).id,
    sessionId: auth.sessionId,
  });
  return sessionView(now, tokens.csrfToken(csrfSubject(now)));
}
