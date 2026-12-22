import { z } from 'zod';
import { isCnpj, isCpf } from '@/lib/format/documents';
import { parseDate } from '@/lib/format/format';
import { removeMask } from '@/lib/format/masks';

/**
 * As regras de campo que se repetem, com as mensagens em português. O campo
 * guarda o texto com máscara, e o resultado do schema sai limpo, como vai para a
 * API: só os caracteres do CPF, a data em "aaaa-mm-dd".
 */

/** O maior inteiro da coluna `...Cents Int` do banco. */
export const MAX_CENTS = 2_147_483_647;

const MESSAGES = {
  cpf: 'CPF inválido. Confira os números.',
  cnpj: 'CNPJ inválido. Confira o que foi digitado.',
  phone: 'Telefone inválido. Use o DDD e o número.',
  cellPhone: 'Celular inválido. Use o DDD e o número.',
  cep: 'CEP inválido. São 8 números.',
  date: 'Data inválida. Use dia, mês e ano, como 05/03/1990.',
  email: 'E-mail inválido. Confira o endereço.',
};

/** Texto obrigatório, sem os espaços das pontas. */
export function requiredText(message: string, max = 200) {
  return z
    .string()
    .trim()
    .min(1, message)
    .max(max, `Use até ${max} caracteres.`);
}

/** Texto que pode ficar vazio. */
export function optionalText(max = 200) {
  return z.string().trim().max(max, `Use até ${max} caracteres.`);
}

function field<T>(
  required: string | undefined,
  invalid: string,
  read: (text: string) => T | null,
) {
  return z.string().transform((text, context): T | null => {
    const value = text.trim();
    if (value === '') {
      if (required) context.addIssue({ code: 'custom', message: required });
      return null;
    }
    const result = read(value);
    if (result === null) context.addIssue({ code: 'custom', message: invalid });
    return result;
  });
}

/*
 * Em todos daqui para baixo, `required` é a mensagem do campo vazio. Sem ela, o
 * campo é opcional, e o vazio sai como `null`.
 */

export function cpf(required?: string) {
  return field(required, MESSAGES.cpf, (text) =>
    isCpf(text) ? removeMask('cpf', text) : null,
  );
}

export function cnpj(required?: string) {
  return field(required, MESSAGES.cnpj, (text) =>
    isCnpj(text) ? removeMask('cnpj', text) : null,
  );
}

export function phone(required?: string) {
  return field(required, MESSAGES.phone, (text) => {
    const digits = removeMask('phone', text);
    // DDD sem zero; com 11 números é celular, e o terceiro é sempre 9.
    return /^[1-9]{2}(9\d{8}|[2-5]\d{7})$/.test(digits) ? digits : null;
  });
}

/** Só celular, com o 9 depois do DDD. */
export function cellPhone(required?: string) {
  return field(required, MESSAGES.cellPhone, (text) => {
    const digits = removeMask('phone', text);
    return /^[1-9]{2}9\d{8}$/.test(digits) ? digits : null;
  });
}

export function cep(required?: string) {
  return field(required, MESSAGES.cep, (text) => {
    const digits = removeMask('cep', text);
    return digits.length === 8 ? digits : null;
  });
}

/** Data digitada, "dd/mm/aaaa". */
export function typedDate(required?: string) {
  return field(required, MESSAGES.date, (text) => {
    const iso = parseDate(text);
    return iso && iso >= '1900-01-01' ? iso : null;
  });
}

export function email(required?: string, invalid = MESSAGES.email) {
  return field(required, invalid, (text) => {
    const result = z.email().max(254).safeParse(text.toLowerCase());
    return result.success ? result.data : null;
  });
}

/** Dinheiro, em centavos. O campo guarda `null` quando está vazio. */
export function money(
  required?: string,
  { min = 0, max = MAX_CENTS }: { min?: number; max?: number } = {},
) {
  return z
    .number()
    .int()
    .min(
      min,
      min === 1 ? 'O valor precisa ser maior que zero.' : 'Valor muito baixo.',
    )
    .max(max, 'Valor muito alto.')
    .nullable()
    .superRefine((value, context) => {
      if (value === null && required) {
        context.addIssue({ code: 'custom', message: required });
      }
    });
}
