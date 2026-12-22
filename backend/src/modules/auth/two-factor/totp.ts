import { Secret, TOTP } from 'otpauth';

/**
 * Códigos do app autenticador (TOTP, RFC 6238) da verificação em duas etapas
 *. Só a configuração que todos os apps aceitam — 6 dígitos,
 * 30 s e SHA-1: Google Authenticator, Microsoft Authenticator, Authy e 2FAS
 * ignoram outros valores e mostrariam códigos errados.
 */
export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;
const TOTP_ISSUER = 'DaskClinic';
// Aceita o código do passo anterior e do seguinte: o relógio do celular pode
// estar até 30 s adiantado ou atrasado.
const TOTP_WINDOW = 1;
// 160 bits, o tamanho do SHA-1 (recomendação da RFC 4226).
const SECRET_BYTES = 20;

/** Segredo novo em base32 (o que o QR code e a chave em texto levam). */
export function generateTotpSecret(): string {
  return new Secret({ size: SECRET_BYTES }).base32;
}

function totpFor(secretBase32: string, label = ''): TOTP {
  return new TOTP({
    issuer: TOTP_ISSUER,
    label,
    algorithm: 'SHA1',
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD_SECONDS,
    secret: Secret.fromBase32(secretBase32),
  });
}

/** `otpauth://totp/...` do QR code; o app mostra "DaskClinic (e-mail)". */
export function totpUri(secretBase32: string, accountLabel: string): string {
  return totpFor(secretBase32, accountLabel).toString();
}

/** Passo de 30 s de um instante. */
export function totpStepAt(nowMs: number): number {
  return Math.floor(nowMs / 1000 / TOTP_PERIOD_SECONDS);
}

/**
 * Passo do código digitado, se ele bate com o segredo (com a folga de um
 * passo para cada lado); `null` se não bate. Quem chama recusa um passo já
 * usado, para o mesmo código não valer duas vezes.
 */
export function matchTotp(
  secretBase32: string,
  code: string,
  nowMs: number = Date.now(),
): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const delta = totpFor(secretBase32).validate({
    token: code,
    timestamp: nowMs,
    window: TOTP_WINDOW,
  });
  return delta === null ? null : totpStepAt(nowMs) + delta;
}

/** Código do instante (testes e roteiros de teste). */
export function totpCodeAt(secretBase32: string, nowMs: number): string {
  return totpFor(secretBase32).generate({ timestamp: nowMs });
}

/** Chave para digitar à mão: grupos de 4 ("JBSW Y3DP EHPK 3PXP ..."). */
export function formatSecretForDisplay(secretBase32: string): string {
  return secretBase32.match(/.{1,4}/g)?.join(' ') ?? secretBase32;
}
