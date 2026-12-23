import { z } from 'zod';

/** O bcrypt da API lê só os primeiros 72 bytes. */
const MAX_BYTES = 72;

/** As regras da senha, iguais às da API. */
export const PASSWORD_RULES: readonly {
  label: string;
  test: (password: string) => boolean;
}[] = [
  { label: '8 caracteres ou mais', test: (text) => [...text].length >= 8 },
  { label: 'Uma letra maiúscula', test: (text) => /\p{Lu}/u.test(text) },
  { label: 'Uma letra minúscula', test: (text) => /\p{Ll}/u.test(text) },
  { label: 'Um número', test: (text) => /\d/.test(text) },
  {
    label: 'Um símbolo, como ! @ # $',
    test: (text) => /[^\p{L}\p{N}\s]/u.test(text),
  },
];

/** O que há de errado na senha nova, ou `null`. */
export function passwordProblem(password: string): string | null {
  if (!password) return 'Crie a senha nova.';
  const missing = PASSWORD_RULES.filter(({ test }) => !test(password)).length;
  if (missing > 0) {
    return `A senha ainda não cumpre ${missing === 1 ? '1 regra' : `${missing} regras`} da lista acima.`;
  }
  return new TextEncoder().encode(password).length > MAX_BYTES
    ? 'Use no máximo 72 caracteres. Cada acento conta como dois.'
    : null;
}

/** A senha nova e a repetição dela. */
export const newPasswordFields = {
  newPassword: z.string().superRefine((password, context) => {
    const message = passwordProblem(password);
    if (message) context.addIssue({ code: 'custom', message });
  }),
  confirmation: z.string().min(1, 'Repita a senha nova.'),
};

/** Para o `superRefine` do formulário que tem os dois campos. */
export function checkConfirmation(
  values: { newPassword: string; confirmation: string },
  context: z.RefinementCtx,
): void {
  if (values.confirmation && values.confirmation !== values.newPassword) {
    context.addIssue({
      code: 'custom',
      path: ['confirmation'],
      message: 'As duas senhas não são iguais. Confira e digite de novo.',
    });
  }
}
