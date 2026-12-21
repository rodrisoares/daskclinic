import type { ValidationError } from 'class-validator';
import { DomainException } from '../errors/domain.exception';
import { ErrorCode } from '../errors/error-codes';

/**
 * Mensagens padrão do class-validator (em inglês) traduzidas para o
 * português. As regras dos DTOs com `message` própria, já em português,
 * passam como vieram. O campo vem do começo da mensagem padrão
 * ("password must be…", "each value in ids must…").
 */
const RULES: readonly [RegExp, (m: RegExpMatchArray) => string][] = [
  [/ should not be empty$/, () => 'Obrigatório.'],
  [/ should not be null or undefined$/, () => 'Obrigatório.'],
  [
    / must be longer than or equal to (\d+) characters?$/,
    (m) => `Mínimo de ${m[1]} caracteres.`,
  ],
  [
    / must be shorter than or equal to (\d+) characters?$/,
    (m) => `Máximo de ${m[1]} caracteres.`,
  ],
  [/ must be a string$/, () => 'Deve ser um texto.'],
  [/ must be an email$/, () => 'E-mail inválido.'],
  [/ must be an integer number$/, () => 'Deve ser um número inteiro.'],
  [
    / must be a number conforming to the specified constraints$/,
    () => 'Deve ser um número.',
  ],
  [/ must not be less than (-?[\d.]+)$/, (m) => `Mínimo: ${m[1]}.`],
  [/ must not be greater than (-?[\d.]+)$/, (m) => `Máximo: ${m[1]}.`],
  [/ must be a positive number$/, () => 'Deve ser maior que zero.'],
  [/ must be a boolean value$/, () => 'Deve ser sim ou não.'],
  [/ must be a UUID$/, () => 'Identificador inválido.'],
  [
    / must be one of the following values: (.+)$/,
    (m) => `Valor inválido (use: ${m[1]}).`,
  ],
  [/ must be a valid enum value$/, () => 'Valor inválido.'],
  [/ must be a valid ISO 8601 date string$/, () => 'Data inválida.'],
  [/ must be a Date instance$/, () => 'Data inválida.'],
  [/ must be an array$/, () => 'Deve ser uma lista.'],
  [
    / must contain no more than (\d+) elements?$/,
    (m) => `No máximo ${m[1]} itens.`,
  ],
  [
    / must contain at least (\d+) elements?$/,
    (m) => `No mínimo ${m[1]} itens.`,
  ],
  [/ must match .+ regular expression$/, () => 'Formato inválido.'],
  [/ must be a URL address$/, () => 'Endereço inválido.'],
  [/ must be a hexadecimal color$/, () => 'Cor inválida.'],
  [/ must be an object$/, () => 'Formato inválido.'],
  [
    / is not strong enough$/,
    () =>
      'Senha fraca: use 8 ou mais caracteres, com maiúscula, minúscula, número e símbolo.',
  ],
  [/ should not exist$/, () => 'Campo não permitido.'],
];

const PROPERTY = /^(?:property |each value in )?(\S+)/;

export type TranslatedValidation = {
  /** Campo da mensagem padrão; null na mensagem própria do DTO. */
  field: string | null;
  message: string;
  /** Veio do texto padrão (genérico, sem o nome do campo). */
  translated: boolean;
};

export function translateValidationMessage(raw: string): TranslatedValidation {
  for (const [pattern, render] of RULES) {
    const match = raw.match(pattern);
    if (match) {
      const field = raw.match(PROPERTY)?.[1] ?? null;
      return { field, message: render(match), translated: true };
    }
  }
  return { field: null, message: raw, translated: false };
}

/** Texto do erro: a 1ª mensagem; a genérica ganha o nome do campo. */
function summary(path: string, first: TranslatedValidation): string {
  return first.translated && path ? `${path}: ${first.message}` : first.message;
}

/**
 * `exceptionFactory` do ValidationPipe global: 400 `VALIDATION_ERROR` com
 * `details.fields` (campo → mensagens em português, inclusive os aninhados,
 * como `items.0.amount`), para o formulário mostrar embaixo do campo, e
 * `details.validation` (a lista plana).
 */
export function validationExceptionFactory(
  errors: ValidationError[],
): DomainException {
  const fields: Record<string, string[]> = {};
  let first: { path: string; t: TranslatedValidation } | null = null;
  const walk = (list: ValidationError[], parent: string) => {
    for (const error of list) {
      const path = parent ? `${parent}.${error.property}` : error.property;
      for (const raw of Object.values(error.constraints ?? {})) {
        const t = translateValidationMessage(raw);
        (fields[path] ??= []).push(t.message);
        first ??= { path, t };
      }
      if (error.children?.length) walk(error.children, path);
    }
  };
  walk(errors, '');
  const firstError = first as { path: string; t: TranslatedValidation } | null;
  return new DomainException({
    code: ErrorCode.VALIDATION_ERROR,
    message: firstError
      ? summary(firstError.path, firstError.t)
      : 'Dados inválidos.',
    details: {
      fields,
      validation: Object.entries(fields).flatMap(([path, messages]) =>
        messages.map((m) => `${path}: ${m}`),
      ),
    },
  });
}

/**
 * Lista plana de um ValidationPipe sem a fábrica acima (testes, pipes
 * locais): traduz e agrupa pelo campo quando a mensagem é a padrão.
 */
export function fromFlatValidation(messages: string[]): {
  message: string;
  details: { fields: Record<string, string[]>; validation: string[] };
} {
  const fields: Record<string, string[]> = {};
  const validation: string[] = [];
  let firstMessage: string | null = null;
  for (const raw of messages) {
    const t = translateValidationMessage(raw);
    const text =
      t.field && t.translated ? `${t.field}: ${t.message}` : t.message;
    validation.push(text);
    if (t.field) (fields[t.field] ??= []).push(t.message);
    firstMessage ??= text;
  }
  return {
    message: firstMessage ?? 'Dados inválidos.',
    details: { fields, validation },
  };
}
