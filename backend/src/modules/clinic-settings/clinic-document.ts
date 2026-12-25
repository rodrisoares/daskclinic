import type { ClinicDocumentType } from '@prisma/client';

/** O dígito verificador: o resto por 11, com 0 no lugar de 10 e de 11. */
function checkDigit(values: readonly number[], weights: readonly number[]) {
  const sum = values.reduce((total, value, i) => total + value * weights[i], 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

const CNPJ_WEIGHTS = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const CPF_WEIGHTS = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
const RULES = {
  CPF: { format: /^\d{11}$/, weights: CPF_WEIGHTS },
  // Desde 2026, os 12 primeiros podem ter letras.
  CNPJ: { format: /^[0-9A-Z]{12}\d{2}$/, weights: CNPJ_WEIGHTS },
} as const;

/** Confere o formato e os dois dígitos. O documento vem sem máscara. */
export function isDocument(type: ClinicDocumentType, document: string) {
  const { format, weights } = RULES[type];
  if (!format.test(document) || /^(.)\1+$/.test(document)) return false;
  // Uma letra vale o código dela menos o do zero, a mesma conta dos números.
  const values = [...document].map((char) => char.charCodeAt(0) - 48);
  const body = values.length - 2;
  return [body, body + 1].every(
    (length) =>
      checkDigit(values.slice(0, length), weights.slice(-length)) ===
      values[length],
  );
}

/** O CPF é de uma pessoa: na auditoria, que não se apaga, fica pela metade. */
export const auditedDocument = (
  type: ClinicDocumentType | null,
  document: string | null,
): string | null =>
  type === 'CPF' && document
    ? `***.${document.slice(3, 6)}.${document.slice(6, 9)}-**`
    : document;
