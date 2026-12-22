import { removeMask } from './masks';

/** O dígito verificador de CPF e CNPJ: soma com pesos, módulo 11. */
function checkDigit(values: number[], weights: number[]): number {
  const sum = values.reduce(
    (total, value, index) => total + value * weights[index],
    0,
  );
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

const CNPJ_WEIGHTS = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

export function isCpf(text: string): boolean {
  const cpf = removeMask('cpf', text);
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1+$/.test(cpf)) return false;
  const digits = [...cpf].map(Number);
  return [9, 10].every(
    (size) =>
      checkDigit(
        digits.slice(0, size),
        digits.slice(0, size).map((_, index) => size + 1 - index),
      ) === digits[size],
  );
}

/** Aceita o CNPJ só de números e o com letras: cada letra vale o código dela menos 48. */
export function isCnpj(text: string): boolean {
  const cnpj = removeMask('cnpj', text);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(cnpj) || /^(.)\1+$/.test(cnpj)) return false;
  const values = [...cnpj].map((char) => char.charCodeAt(0) - 48);
  return [12, 13].every(
    (size) =>
      checkDigit(values.slice(0, size), CNPJ_WEIGHTS.slice(13 - size)) ===
      values[size],
  );
}
