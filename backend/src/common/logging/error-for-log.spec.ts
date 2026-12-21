import { errorForLog } from './error-for-log';

describe('errorForLog', () => {
  it('erro de validação do Prisma: só o cabeçalho e a causa, sem os argumentos', () => {
    const err = new Error(
      [
        '',
        'Invalid `prisma.user.findMany()` invocation:',
        '',
        '{',
        '  where: {',
        '    email: "ana@x.com",',
        '    name: "Ana Souza",',
        '    cpf: "123.456.789-00"',
        '  },',
        '  take: "abc"',
        '}',
        '',
        'Argument `take`: Invalid value provided. Expected Int, provided String.',
      ].join('\n'),
    );
    err.name = 'PrismaClientValidationError';
    err.stack = `${err.name}: ${err.message}\n    at Foo.bar (x.ts:1:1)`;

    const safe = errorForLog(err);

    expect(safe.message).toBe(
      'Invalid `prisma.user.findMany()` invocation: Argument `take`: Invalid value provided. Expected Int, provided String.',
    );
    expect(safe.stack).not.toContain('Ana Souza');
    expect(safe.stack).not.toContain('ana@x.com');
    expect(safe.stack).toContain('at Foo.bar');
  });

  it('outros erros passam pelo redator', () => {
    const safe = errorForLog(
      new Error(
        'falhou para ana@x.com, CPF 123.456.789-00, tel (11) 98765-4321',
      ),
    );
    expect(safe.message).toBe('falhou para [email], CPF [cpf], tel [phone]');
  });
});
