import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { LoggedIn, Public } from '../../common/access/access.decorators';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { RateLimit } from '../rate-limit/rate-limit.guard';
import {
  LoginDto,
  ReadSessionDto,
  SelectClinicDto,
  VerifyLoginCodeDto,
} from './auth.dto';
import {
  ACCESS_COOKIE,
  clearSessionCookies,
  readCookie,
  REFRESH_COOKIE,
  setDeviceCookie,
  setSessionCookies,
} from './auth-cookies';
import { csrfSubject, isInUse } from './access.guard';
import { accountPerson, type AuthSession, type ClientInfo } from './auth-types';
import { Client, CurrentAuth } from './current-auth.decorator';
import { LoginService } from './login.service';
import {
  type AuditedEnd,
  type SessionListItem,
  SessionService,
} from './session.service';
import { type SessionView, sessionView } from './session-view';
import { TokenService } from './token.service';

export type LoginResponse =
  | { status: 'SIGNED_IN'; session: SessionView }
  | { status: 'TWO_FACTOR'; ticket: string; expiresInSeconds: number };

const endedBy = (auth: AuthSession, client: ClientInfo): AuditedEnd => ({
  person: accountPerson(auth),
  action: 'access.sessions_ended',
  by: 'person',
  client,
});

/** Entrar, sair, renovar, escolher a clínica e ver as próprias sessões. */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly logins: LoginService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
  ) {}

  @Post('login')
  @HttpCode(200)
  @Public()
  @RateLimit({ name: 'login', limit: 30, windowSeconds: 60 })
  async login(
    @Body() { rememberMe = false, ...body }: LoginDto,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<LoginResponse> {
    const result = await this.logins.login({ ...body, rememberMe }, client);
    if (result.kind === 'two-factor') {
      const { ticket, expiresInSeconds } = result;
      return { status: 'TWO_FACTOR', ticket, expiresInSeconds };
    }
    setSessionCookies(reply, result.tokens);
    setDeviceCookie(reply, client.deviceId);
    return { status: 'SIGNED_IN', session: await this.view(result) };
  }

  @Post('login/code')
  @HttpCode(200)
  @Public()
  @RateLimit({ name: 'login-code', limit: 30, windowSeconds: 60 })
  async loginCode(
    @Body() { ticket, code }: VerifyLoginCodeDto,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<LoginResponse> {
    const result = await this.logins.verifyCode(ticket, code, client);
    setSessionCookies(reply, result.tokens);
    setDeviceCookie(reply, client.deviceId);
    return { status: 'SIGNED_IN', session: await this.view(result) };
  }

  /** Troca os cookies. O front a chama quando o de acesso vence. */
  @Post('refresh')
  @HttpCode(204)
  @Public()
  @RateLimit({ name: 'refresh', limit: 120, windowSeconds: 60 })
  async refresh(
    @Req() request: FastifyRequest,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    try {
      setSessionCookies(
        reply,
        await this.sessions.refresh(
          readCookie(request, REFRESH_COOKIE),
          client,
          isInUse(request),
        ),
      );
    } catch (err: unknown) {
      if (
        err instanceof DomainException &&
        err.code === ErrorCode.SESSION_ENDED
      ) {
        clearSessionCookies(reply);
      }
      throw err;
    }
  }

  @Post('logout')
  @HttpCode(204)
  @Public()
  async logout(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    clearSessionCookies(reply);
    await this.sessions.logout(
      readCookie(request, ACCESS_COOKIE),
      readCookie(request, REFRESH_COOKIE),
    );
  }

  /** Quem está logado, com as clínicas, as permissões e o que falta fazer. */
  @Get('session')
  @LoggedIn(
    'CHANGE_PASSWORD',
    'SETUP_TWO_FACTOR',
    'CLINIC_BLOCKED',
    'ACCEPT_LEGAL',
    'SUPPORT_TIME_UP',
    'SUPPORT_ENDED',
  )
  async session(
    @CurrentAuth() auth: AuthSession,
    @Query() { opening }: ReadSessionDto,
  ): Promise<SessionView> {
    // No acesso de suporte, a página aberta não é a da pessoa vista.
    if (opening && !auth.support) {
      await this.sessions.markOpened(auth);
      return this.view({ sessionId: auth.sessionId, userId: auth.user.id });
    }
    return sessionView(auth, this.tokens.csrfToken(csrfSubject(auth)));
  }

  @Post('clinic')
  @HttpCode(200)
  @LoggedIn('CLINIC_BLOCKED')
  async selectClinic(
    @Body() { clinicId }: SelectClinicDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<SessionView> {
    await this.sessions.selectClinic(auth, clinicId, client);
    return this.view({ sessionId: auth.sessionId, userId: auth.user.id });
  }

  @Get('sessions')
  @LoggedIn()
  list(@CurrentAuth() auth: AuthSession): Promise<SessionListItem[]> {
    return this.sessions.list(auth);
  }

  /** Encerra as outras sessões e fica só com a atual. */
  @Delete('sessions')
  @LoggedIn()
  async endOthers(
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<{ ended: number }> {
    return {
      ended: await this.sessions.revokeAll(auth.user.id, 'ended_by_user', {
        except: auth.sessionId,
        audit: endedBy(auth, client),
      }),
    };
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  @LoggedIn()
  async end(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    // Encerrar a sessão em uso é o mesmo que sair, e sair não é registrado.
    const audit = id === auth.sessionId ? undefined : endedBy(auth, client);
    if (
      !(await this.sessions.revoke(auth.user.id, id, 'ended_by_user', audit))
    ) {
      throw new DomainException({
        code: ErrorCode.NOT_FOUND,
        message: 'Esta sessão já foi encerrada.',
      });
    }
    if (id === auth.sessionId) clearSessionCookies(reply);
  }

  private async view(claims: {
    sessionId: string;
    userId: string;
  }): Promise<SessionView> {
    const auth = await this.sessions.load(claims);
    return sessionView(auth, this.tokens.csrfToken(csrfSubject(auth)));
  }
}
