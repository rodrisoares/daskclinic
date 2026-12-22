import { createHmac, randomInt } from 'node:crypto';
import { authConfig } from '../../../config/auth-config';

/**
 * Códigos de recuperação da verificação em duas etapas: para
 * entrar sem o celular. Dez, de uso único, mostrados uma vez só (na ativação
 * ou ao gerar outros); o banco guarda só o hash.
 *
 * Oito caracteres de um alfabeto sem os parecidos (0/O, 1/I/L), no formato
 * `XXXX-XXXX` das telas. Aceitos com ou sem o traço, em maiúsculas ou
 * minúsculas.
 */
export const RECOVERY_CODE_COUNT = 10;
const RECOVERY_CODE_LENGTH = 8;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function randomCode(): string {
  let code = '';
  for (let i = 0; i < RECOVERY_CODE_LENGTH; i++) {
    code += ALPHABET[randomInt(ALPHABET.length)];
  }
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** Códigos novos, sem repetição, no formato de exibição. */
export function generateRecoveryCodes(): string[] {
  const codes = new Set<string>();
  while (codes.size < RECOVERY_CODE_COUNT) codes.add(randomCode());
  return [...codes];
}

/** Só letras e números, em maiúsculas (o que foi colado com traço ou espaço). */
export function normalizeRecoveryCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** O que o usuário digitou tem a forma de um código de recuperação. */
export function looksLikeRecoveryCode(input: string): boolean {
  const normalized = normalizeRecoveryCode(input);
  return (
    normalized.length === RECOVERY_CODE_LENGTH && !/^\d+$/.test(normalized)
  );
}

/**
 * O hash leva a chave do servidor: são códigos curtos, e com um hash comum quem
 * copiasse o banco descobriria todos por tentativa.
 */
export function hashRecoveryCode(input: string): string {
  return createHmac('sha256', authConfig().twoFactorKey)
    .update(normalizeRecoveryCode(input))
    .digest('hex');
}
