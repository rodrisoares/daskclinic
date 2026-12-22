import { createHash, randomInt } from 'node:crypto';

/**
 * Códigos de recuperação da verificação em duas etapas: para
 * entrar sem o celular. Dez, de uso único, mostrados uma vez só (na ativação
 * ou ao gerar outros); o banco guarda só o sha256.
 *
 * Dez caracteres de um alfabeto sem os parecidos (0/o, 1/l/i) — cerca de 50
 * bits cada —, no formato `abcde-fghjk`. Aceitos com ou sem o traço, em
 * maiúsculas ou minúsculas.
 */
export const RECOVERY_CODE_COUNT = 10;
const RECOVERY_CODE_LENGTH = 10;
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function randomCode(): string {
  let code = '';
  for (let i = 0; i < RECOVERY_CODE_LENGTH; i++) {
    code += ALPHABET[randomInt(ALPHABET.length)];
  }
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}

/** Códigos novos, sem repetição, no formato de exibição. */
export function generateRecoveryCodes(): string[] {
  const codes = new Set<string>();
  while (codes.size < RECOVERY_CODE_COUNT) codes.add(randomCode());
  return [...codes];
}

/** Só letras e números, em minúsculas (o que foi colado com traço ou espaço). */
export function normalizeRecoveryCode(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** O que o usuário digitou tem a forma de um código de recuperação. */
export function looksLikeRecoveryCode(input: string): boolean {
  const normalized = normalizeRecoveryCode(input);
  return (
    normalized.length === RECOVERY_CODE_LENGTH && !/^\d+$/.test(normalized)
  );
}

export function hashRecoveryCode(input: string): string {
  return createHash('sha256')
    .update(normalizeRecoveryCode(input))
    .digest('hex');
}
