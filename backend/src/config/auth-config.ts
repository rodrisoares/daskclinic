import { parseSecretBoxKey } from '../common/crypto/secret-box';
import { corsOrigins } from './cors-origins';

type Env = Record<string, string | undefined>;

export const DEFAULT_BCRYPT_ROUNDS = 12;
/** Menos que isto em produção deixa o hash barato demais de atacar. */
const MIN_PRODUCTION_ROUNDS = 10;
export const JWT_SECRET_MIN_LENGTH = 32;

const HOW_TO_CREATE =
  'Rode "npm run secrets" em backend/ e cole no .env as linhas que ele mostrar.';

export interface AuthConfig {
  jwtSecret: string;
  /** A chave anterior, aceita enquanto os tokens assinados com ela vencem. */
  previousJwtSecret?: string;
  twoFactorKey: Buffer;
  bcryptRounds: number;
  /** Endereço do front, para os links dos e-mails. Sem barra no fim. */
  appUrl: string;
  secureCookies: boolean;
  /** Sem a chave, o captcha fica desligado. */
  turnstileSecret?: string;
}

export interface EmailConfig {
  /** Sem a chave, o e-mail sai no terminal, em vez de ser enviado. */
  resendApiKey?: string;
  from: string;
  webhookSecret?: string;
}

const text = (env: Env, key: string): string | undefined =>
  env[key]?.trim() || undefined;

const isProduction = (env: Env): boolean =>
  text(env, 'NODE_ENV') === 'production';

function appUrl(env: Env): string {
  // Fora de produção, o front dos links é o mesmo que chama a API.
  return text(env, 'APP_URL') ?? corsOrigins(env)[0];
}

/** O que está errado na configuração do login e dos e-mails. */
export function authConfigProblems(env: Env = process.env): string[] {
  const problems: string[] = [];
  const secret = text(env, 'JWT_SECRET');
  if (!secret) {
    problems.push(`JWT_SECRET não definida. ${HOW_TO_CREATE}`);
  } else if (secret.length < JWT_SECRET_MIN_LENGTH) {
    problems.push(
      `JWT_SECRET curta demais: use ${JWT_SECRET_MIN_LENGTH} caracteres ou mais.`,
    );
  }
  const previous = text(env, 'JWT_SECRET_PREVIOUS');
  if (previous && previous.length < JWT_SECRET_MIN_LENGTH) {
    problems.push(
      `JWT_SECRET_PREVIOUS curta demais: use ${JWT_SECRET_MIN_LENGTH} caracteres ou mais, ou deixe vazia.`,
    );
  }
  if (!text(env, 'TWO_FACTOR_ENCRYPTION_KEY')) {
    problems.push(`TWO_FACTOR_ENCRYPTION_KEY não definida. ${HOW_TO_CREATE}`);
  } else if (!parseSecretBoxKey(env.TWO_FACTOR_ENCRYPTION_KEY)) {
    problems.push(
      'TWO_FACTOR_ENCRYPTION_KEY inválida: precisa ter 32 bytes em base64.',
    );
  }
  const rounds = text(env, 'BCRYPT_ROUNDS');
  const min = isProduction(env) ? MIN_PRODUCTION_ROUNDS : 4;
  if (
    rounds !== undefined &&
    !(/^\d+$/.test(rounds) && Number(rounds) >= min && Number(rounds) <= 15)
  ) {
    problems.push(
      `BCRYPT_ROUNDS inválida: "${rounds}". Use um número de ${min} a 15 ou deixe vazia.`,
    );
  }
  const url = text(env, 'APP_URL');
  if (url !== undefined && !isOrigin(url)) {
    problems.push(
      `APP_URL inválida: "${url}". Use só o endereço do front, sem caminho nem barra no fim.`,
    );
  }
  if (isProduction(env)) {
    // Sem elas, o sistema subiria sem captcha e com os links de acesso no log.
    for (const key of [
      'APP_URL',
      'RESEND_API_KEY',
      'EMAIL_FROM',
      'TURNSTILE_SECRET_KEY',
    ]) {
      if (!text(env, key)) {
        problems.push(`${key} não definida. Em produção, ela é obrigatória.`);
      }
    }
  }
  return problems;
}

function isOrigin(value: string): boolean {
  try {
    return /^https?:/.test(value) && new URL(value).origin === value;
  } catch {
    return false;
  }
}

/** A configuração do login. O `validateEnv()` já a conferiu na subida. */
export function authConfig(env: Env = process.env): AuthConfig {
  const twoFactorKey = parseSecretBoxKey(env.TWO_FACTOR_ENCRYPTION_KEY);
  const jwtSecret = text(env, 'JWT_SECRET');
  if (!jwtSecret || !twoFactorKey) {
    throw new Error(authConfigProblems(env).join('\n'));
  }
  const url = appUrl(env);
  return {
    jwtSecret,
    previousJwtSecret: text(env, 'JWT_SECRET_PREVIOUS'),
    twoFactorKey,
    bcryptRounds: Number(text(env, 'BCRYPT_ROUNDS') ?? DEFAULT_BCRYPT_ROUNDS),
    appUrl: url,
    secureCookies: isProduction(env) || url.startsWith('https://'),
    turnstileSecret: text(env, 'TURNSTILE_SECRET_KEY'),
  };
}

export function emailConfig(env: Env = process.env): EmailConfig {
  return {
    resendApiKey: text(env, 'RESEND_API_KEY'),
    from: text(env, 'EMAIL_FROM') ?? 'DaskClinic <onboarding@resend.dev>',
    webhookSecret: text(env, 'RESEND_WEBHOOK_SECRET'),
  };
}
