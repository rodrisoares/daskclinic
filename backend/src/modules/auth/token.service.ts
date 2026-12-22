import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHmac, randomUUID } from 'node:crypto';
import { safeEqual, sha256 } from '../../common/crypto/sha256';
import { authConfig } from '../../config/auth-config';

export const ACCESS_TTL_SECONDS = 15 * 60;

type TokenKind = 'access' | 'refresh';

export interface TokenClaims {
  userId: string;
  sessionId: string;
}

const kidOf = (secret: string) => sha256(secret).slice(0, 16);

/**
 * Assina e confere os tokens da sessão e o do CSRF. A chave anterior
 * (`JWT_SECRET_PREVIOUS`) ainda confere, para trocar a chave sem derrubar as
 * sessões. O `kid` do token diz qual das duas usar.
 */
@Injectable()
export class TokenService {
  private readonly secrets: string[];

  constructor(private readonly jwt: JwtService) {
    const { jwtSecret, previousJwtSecret } = authConfig();
    this.secrets = [jwtSecret, previousJwtSecret].filter(
      (secret) => secret !== undefined,
    );
  }

  sign(kind: TokenKind, claims: TokenClaims, ttlSeconds: number): string {
    const [secret] = this.secrets;
    return this.jwt.sign(
      { typ: kind, sid: claims.sessionId },
      {
        secret,
        keyid: kidOf(secret),
        algorithm: 'HS256',
        subject: claims.userId,
        // Dois tokens do mesmo segundo precisam ser diferentes.
        jwtid: randomUUID(),
        expiresIn: ttlSeconds,
      },
    );
  }

  /** Os dados do token, ou `null` se ele não vale. */
  verify(
    kind: TokenKind,
    token: string | undefined,
    { ignoreExpiration = false } = {},
  ): TokenClaims | null {
    if (!token) return null;
    try {
      const decoded = this.jwt.decode<{ header: { kid?: string } } | null>(
        token,
        { complete: true },
      );
      const secret = this.secrets.find(
        (item) => kidOf(item) === decoded?.header.kid,
      );
      if (!secret) return null;
      const claims = this.jwt.verify<{ typ: string; sub: string; sid: string }>(
        token,
        { secret, algorithms: ['HS256'], ignoreExpiration },
      );
      return claims.typ === kind
        ? { userId: claims.sub, sessionId: claims.sid }
        : null;
    } catch {
      return null;
    }
  }

  /**
   * O valor do `X-CSRF-Token` de uma sessão. Sai da própria sessão, então o de
   * outra pessoa, ou o de um login anterior, não serve.
   */
  csrfToken(sessionId: string): string {
    return this.csrfWith(this.secrets[0], sessionId);
  }

  isCsrfTokenValid(sessionId: string, given: unknown): boolean {
    return (
      typeof given === 'string' &&
      this.secrets.some((secret) =>
        safeEqual(given, this.csrfWith(secret, sessionId)),
      )
    );
  }

  private csrfWith(secret: string, sessionId: string): string {
    return createHmac('sha256', secret)
      .update(`csrf:${sessionId}`)
      .digest('base64url');
  }
}
