import { connectionTarget, describeConnectionError } from './connection-error';

/** Erro no formato do Prisma, com o motivo do adaptador do `pg`. */
function prismaError(cause: Record<string, unknown>, code = 'P2010') {
  return Object.assign(
    new Error('\nInvalid `prisma.$queryRaw()` invocation:\n\n\n'),
    { code, meta: { driverAdapterError: { cause } } },
  );
}

/** Erro no formato do `pg`, com o código do Postgres ou do sistema. */
function pgError(code: string, message = 'texto do servidor') {
  return Object.assign(new Error(message), { code });
}

const target = connectionTarget(
  new URL(
    'postgresql://daskclinic_app:segredo%40123@localhost:5499/daskclinic',
  ),
);

describe('connectionTarget', () => {
  it('guarda usuário, host, porta e banco, sem a senha', () => {
    expect(target).toEqual({
      user: 'daskclinic_app',
      host: 'localhost',
      port: '5499',
      database: 'daskclinic',
    });
    expect(JSON.stringify(target)).not.toContain('segredo');
  });

  it('usa a porta 5432 quando a URL não traz', () => {
    expect(connectionTarget(new URL('postgresql://u:p@h/db')).port).toBe(
      '5432',
    );
  });
});

describe('describeConnectionError', () => {
  it.each([
    [
      'ECONNREFUSED no Prisma',
      Object.assign(new Error(''), { code: 'ECONNREFUSED' }),
    ],
    ['ECONNREFUSED no pg', pgError('ECONNREFUSED')],
    ['ETIMEDOUT', pgError('ETIMEDOUT')],
    ['DatabaseNotReachable', prismaError({ kind: 'DatabaseNotReachable' })],
  ])('banco fora do ar (%s)', (_label, err) => {
    expect(describeConnectionError(err, target)).toBe(
      'o Postgres não respondeu em localhost:5499. Confira se o serviço está no ar e o host e a porta da URL.',
    );
  });

  it('usa o host e a porta do erro quando o Prisma informa', () => {
    expect(
      describeConnectionError(
        prismaError({ kind: 'DatabaseNotReachable', host: 'db', port: 6543 }),
        target,
      ),
    ).toContain('em db:6543');
  });

  it('host que não existe', () => {
    expect(describeConnectionError(pgError('ENOTFOUND'), target)).toBe(
      'o servidor "localhost" não foi encontrado. Confira o host da URL.',
    );
  });

  it('senha recusada, sem o texto do servidor com acentos quebrados', () => {
    const prisma = prismaError({
      kind: 'AuthenticationFailed',
      originalCode: '28P01',
      originalMessage: 'autentica\ufffd\ufffdo do tipo senha falhou',
      user: 'daskclinic_app',
    });
    const pg = pgError('28P01', 'autentica\ufffd\ufffdo');

    for (const err of [prisma, pg]) {
      const message = describeConnectionError(err, target);
      expect(message).toBe(
        'senha recusada para o papel "daskclinic_app". Confira a senha da URL. Depois de trocar a senha da DATABASE_URL, rode o npm run db:role.',
      );
      expect(message).not.toContain('\ufffd');
    }
  });

  it('senha recusada de outro papel, sem a dica do db:role', () => {
    expect(
      describeConnectionError(pgError('28P01'), { user: 'postgres' }),
    ).toBe('senha recusada para o papel "postgres". Confira a senha da URL.');
  });

  it('papel sem login', () => {
    expect(describeConnectionError(pgError('28000'), target)).toContain(
      'o papel "daskclinic_app" não pode entrar no Postgres',
    );
  });

  it('banco que não existe', () => {
    expect(
      describeConnectionError(
        prismaError({ kind: 'DatabaseDoesNotExist', db: 'outro' }),
        target,
      ),
    ).toBe('o banco "outro" não existe. Confira o nome do banco na URL.');
    expect(describeConnectionError(pgError('3D000'), target)).toContain(
      'o banco "daskclinic" não existe',
    );
  });

  it('sem permissão para entrar no banco', () => {
    expect(describeConnectionError(pgError('42501'), target)).toBe(
      'o papel "daskclinic_app" não tem permissão para entrar no banco "daskclinic". Rode o npm run db:role.',
    );
  });

  it('excesso de conexões, demora e TLS', () => {
    expect(describeConnectionError(pgError('53300'))).toContain(
      'excesso de conexões',
    );
    expect(
      describeConnectionError(prismaError({ kind: 'SocketTimeout' })),
    ).toBe('o Postgres demorou demais para responder.');
    expect(
      describeConnectionError(
        prismaError({ kind: 'TlsConnectionError', reason: 'certificado' }),
      ),
    ).toBe('falha na conexão segura (TLS): certificado.');
    expect(
      describeConnectionError(prismaError({ kind: 'TlsConnectionError' })),
    ).toBe('falha na conexão segura (TLS).');
  });

  it('caso desconhecido: o texto original, sem o cabeçalho do Prisma', () => {
    const err = new Error(
      '\nInvalid `prisma.$queryRaw()` invocation:\n\n\nRaw query failed. Code: `XX000`.',
    );

    expect(describeConnectionError(err)).toBe(
      'Raw query failed. Code: `XX000`.',
    );
  });

  it('caso desconhecido sem texto: diz o código', () => {
    expect(describeConnectionError(prismaError({ kind: 'Outro' }))).toBe(
      'falha sem descrição (código P2010).',
    );
    expect(describeConnectionError('')).toBe('falha sem descrição.');
  });
});
