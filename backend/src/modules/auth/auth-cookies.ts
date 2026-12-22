import type { FastifyReply, FastifyRequest } from 'fastify';
import { authConfig } from '../../config/auth-config';
import { ACCESS_TTL_SECONDS } from './token.service';

/**
 * Nomes próprios: em localhost, os cookies valem para todas as portas, e outro
 * sistema na mesma máquina apagaria os nossos.
 */
export const ACCESS_COOKIE = 'dc_access';
export const REFRESH_COOKIE = 'dc_refresh';

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  /** Vida do cookie. Sem ela, ele acaba quando o navegador fecha. */
  maxAgeSeconds?: number;
}

const options = (path: string) => ({
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: authConfig().secureCookies,
  path,
});
const ACCESS_PATH = '/api';
/** O token de renovação só vai para as rotas de login. */
const REFRESH_PATH = '/api/auth';

export function setSessionCookies(
  reply: FastifyReply,
  { accessToken, refreshToken, maxAgeSeconds }: SessionTokens,
): void {
  const persistent = maxAgeSeconds !== undefined;
  reply.setCookie(ACCESS_COOKIE, accessToken, {
    ...options(ACCESS_PATH),
    ...(persistent && { maxAge: ACCESS_TTL_SECONDS }),
  });
  reply.setCookie(REFRESH_COOKIE, refreshToken, {
    ...options(REFRESH_PATH),
    ...(persistent && { maxAge: maxAgeSeconds }),
  });
}

export function clearSessionCookies(reply: FastifyReply): void {
  reply.clearCookie(ACCESS_COOKIE, options(ACCESS_PATH));
  reply.clearCookie(REFRESH_COOKIE, options(REFRESH_PATH));
}

export function readCookie(
  request: FastifyRequest,
  name: string,
): string | undefined {
  // Sem o plugin de cookies (testes de outros módulos), não há cookie nenhum.
  const cookies = request.cookies as
    Record<string, string | undefined> | undefined;
  return cookies?.[name];
}
