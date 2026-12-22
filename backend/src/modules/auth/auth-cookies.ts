import type { FastifyReply, FastifyRequest } from 'fastify';
import { randomBytes } from 'node:crypto';
import { authConfig } from '../../config/auth-config';
import { ACCESS_TTL_SECONDS } from './token.service';

/**
 * Nomes próprios: em localhost, os cookies valem para todas as portas, e outro
 * sistema na mesma máquina apagaria os nossos.
 */
export const ACCESS_COOKIE = 'dc_access';
export const REFRESH_COOKIE = 'dc_refresh';
/** O navegador, para reconhecer um aparelho novo. Não abre nada sozinho. */
export const DEVICE_COOKIE = 'dc_device';
const DEVICE_TTL_SECONDS = 365 * 24 * 60 * 60;
const DEVICE_ID = /^[\w-]{43}$/;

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

/** O id do navegador. Sem o cookie, um novo, que o login grava. */
export function deviceIdOf(request: FastifyRequest): string {
  const known = readCookie(request, DEVICE_COOKIE);
  return known && DEVICE_ID.test(known)
    ? known
    : randomBytes(32).toString('base64url');
}

/** Vale um ano, contado da última entrada. Sair não o apaga. */
export function setDeviceCookie(reply: FastifyReply, deviceId: string): void {
  reply.setCookie(DEVICE_COOKIE, deviceId, {
    ...options(REFRESH_PATH),
    maxAge: DEVICE_TTL_SECONDS,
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
