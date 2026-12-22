import { applyDecorators } from '@nestjs/common';
import { ValidateBy } from 'class-validator';

/** O bcrypt lê só os primeiros 72 bytes: o resto não protegeria nada. */
export const PASSWORD_MAX_BYTES = 72;

const RULES: readonly (readonly [string, RegExp])[] = [
  ['8 caracteres ou mais', /^.{8,}$/su],
  ['uma letra maiúscula', /\p{Lu}/u],
  ['uma letra minúscula', /\p{Ll}/u],
  ['um número', /\d/],
  ['um símbolo, como ! @ # $', /[^\p{L}\p{N}\s]/u],
];

/** O que falta na senha. Vazio quando ela serve. */
export function passwordProblems(password: unknown): string[] {
  const text = typeof password === 'string' ? password : '';
  const missing = RULES.filter(([, rule]) => !rule.test(text)).map(
    ([label]) => label,
  );
  if (Buffer.byteLength(text) > PASSWORD_MAX_BYTES) {
    missing.push('no máximo 72 caracteres (cada acento conta como dois)');
  }
  return missing;
}

/** A política de senha, igual em todo lugar que cria uma. */
export const IsStrongPassword = () =>
  applyDecorators(
    ValidateBy({
      name: 'strongPassword',
      validator: {
        validate: (value: unknown) => passwordProblems(value).length === 0,
        defaultMessage: (args) =>
          `A senha precisa ter: ${passwordProblems(args?.value).join('; ')}.`,
      },
    }),
  );
