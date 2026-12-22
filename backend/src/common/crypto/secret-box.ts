import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * Cifra de segredos que o servidor precisa ler de volta (o
 * segredo do TOTP da verificação em duas etapas). AES-256-GCM com IV
 * aleatório e um "contexto" autenticado (AAD) — o id do dono —, para o
 * segredo de uma conta não valer copiado para outra linha.
 *
 * Formato guardado: `v1.<iv>.<tag>.<cifrado>`, em base64url. O `v1` deixa
 * espaço para uma troca de chave sem migrar tudo de uma vez.
 */
const FORMAT_VERSION = 'v1';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * Chave de 32 bytes em base64 (ou base64url), como sai de
 * `openssl rand -base64 32`. `null` quando ausente ou com outro tamanho.
 */
export function parseSecretBoxKey(raw: unknown): Buffer | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(trimmed)) return null;
  // O decodificador `base64` do Node também aceita o alfabeto base64url.
  const key = Buffer.from(trimmed, 'base64');
  return key.length === KEY_BYTES ? key : null;
}

export function sealSecret(
  plain: string,
  key: Buffer,
  context: string,
): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(context, 'utf8'));
  const encrypted = Buffer.concat([
    cipher.update(plain, 'utf8'),
    cipher.final(),
  ]);
  return [
    FORMAT_VERSION,
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.');
}

/**
 * Decifra o que o `sealSecret` gravou com a mesma chave e o mesmo contexto.
 * Lança se o formato, a chave ou o contexto não baterem (o GCM recusa).
 */
export function openSecret(
  sealed: string,
  key: Buffer,
  context: string,
): string {
  const parts = sealed.split('.');
  if (parts.length !== 4 || parts[0] !== FORMAT_VERSION) {
    throw new Error('Segredo cifrado em formato desconhecido');
  }
  const iv = Buffer.from(parts[1], 'base64url');
  const tag = Buffer.from(parts[2], 'base64url');
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
    throw new Error('Segredo cifrado em formato desconhecido');
  }
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(context, 'utf8'));
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(Buffer.from(parts[3], 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}
