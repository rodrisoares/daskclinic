import { scrubPii } from './scrub-pii';

/**
 * Erros do Prisma cuja mensagem traz os argumentos da chamada, com os
 * valores (o Prisma 7 monta a de validação sempre com eles).
 */
const PRISMA_ARGUMENT_ERRORS = new Set([
  'PrismaClientValidationError',
  'PrismaClientUnknownRequestError',
]);
const INVOCATION_RE = /Invalid `[^`]+` invocation/;

/**
 * Mensagem e stack de um erro prontos para o log e o registro de erros:
 * - erro de validação/desconhecido do Prisma fica só com o cabeçalho
 *   ("Invalid `prisma.x.y()` invocation") e a causa (última linha), sem os argumentos da
 *   chamada (nomes, valores e o que mais estivesse no `where`/`data`);
 * - o resto passa pelo `scrubPii` (e-mail, CPF, telefone, tokens, números
 *   longos).
 */
export function errorForLog(err: unknown): { message: string; stack?: string } {
  if (!(err instanceof Error)) {
    return { message: scrubPii(String(err)) ?? 'unknown' };
  }
  let message = err.message;
  let stack = err.stack;
  if (PRISMA_ARGUMENT_ERRORS.has(err.name) || INVOCATION_RE.test(message)) {
    const lines = message
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const header = lines
      .find((l) => INVOCATION_RE.test(l))
      ?.match(INVOCATION_RE)?.[0];
    const cause = lines[lines.length - 1] ?? '';
    message = header && cause !== header ? `${header}: ${cause}` : cause;
    const frames = (stack ?? '').split('\n').filter((l) => /^\s+at /.test(l));
    stack = [`${err.name}: ${message}`, ...frames].join('\n');
  }
  return {
    message: scrubPii(message) ?? 'unknown',
    stack: scrubPii(stack),
  };
}
