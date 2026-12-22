import { Injectable, Logger } from '@nestjs/common';
import { authConfig } from '../../config/auth-config';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const TURNSTILE_TIMEOUT_MS = 5_000;

/**
 * O captcha da Cloudflare. Sem a chave, fica desligado. Com a Cloudflare fora
 * do ar, a pessoa passa: o bloqueio e os limites de tentativas continuam.
 */
@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);

  get enabled(): boolean {
    return authConfig().turnstileSecret !== undefined;
  }

  async verify(token: string, ip: string): Promise<boolean> {
    const secret = authConfig().turnstileSecret;
    if (!secret) return true;
    const body = new URLSearchParams({ secret, response: token });
    // Um IPv6 conta pela rede, que não é um endereço: fica de fora.
    if (!ip.includes('/')) body.set('remoteip', ip);
    let result: { success?: boolean; 'error-codes'?: string[] };
    try {
      const response = await fetch(VERIFY_URL, {
        method: 'POST',
        body,
        signal: AbortSignal.timeout(TURNSTILE_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      result = (await response.json()) as typeof result;
    } catch (err: unknown) {
      this.logger.warn(
        `Turnstile fora do ar (${err instanceof Error ? err.message : String(err)}): a tentativa passa.`,
      );
      return true;
    }
    if (result.success === true) return true;
    const codes = result['error-codes'] ?? [];
    if (codes.some((code) => code.endsWith('-input-secret'))) {
      this.logger.error('A Cloudflare recusou a TURNSTILE_SECRET_KEY.');
    }
    return false;
  }
}
