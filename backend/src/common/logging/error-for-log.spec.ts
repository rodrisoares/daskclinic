import { errorForLog } from './error-for-log';

describe('errorForLog', () => {
  it('um erro sem texto ainda diz alguma coisa', () => {
    expect(errorForLog(undefined).message).toBe('undefined');
    expect(errorForLog(new Error('')).message).toBe('');
    const prisma = new Error('');
    prisma.name = 'PrismaClientValidationError';
    prisma.stack = undefined;
    expect(errorForLog(prisma)).toEqual({
      message: '',
      stack: 'PrismaClientValidationError: ',
    });
  });

  it('o que não é um Error vira texto, também sem dado pessoal', () => {
    const { message, stack } = errorForLog('falhou para ana@exemplo.com');
    expect(message).toMatch(/^falhou para /);
    expect(message).not.toContain('ana@exemplo.com');
    expect(stack).toBeUndefined();
  });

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

describe('errorForLog, formas raras', () => {
  it('o que foi lançado sem ser um erro vira texto', () => {
    expect(errorForLog('caiu')).toEqual({ message: 'caiu' });
  });

  it('erro do Prisma sem texto nenhum', () => {
    const err = new Error('');
    err.name = 'PrismaClientUnknownRequestError';
    expect(errorForLog(err).stack).toContain('PrismaClientUnknownRequestError');
  });

  it('erro do Prisma sem cabeçalho ou sem pilha', () => {
    const err = new Error('só a causa');
    err.name = 'PrismaClientValidationError';
    err.stack = undefined;
    expect(errorForLog(err)).toEqual({
      message: 'só a causa',
      stack: 'PrismaClientValidationError: só a causa',
    });
  });
});
