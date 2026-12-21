import { runAsSystem } from '../common/context/request-context';
import {
  DEFAULT_POOL_MAX,
  DEFAULT_STATEMENT_TIMEOUT_MS,
  POOL_CONNECTION_TIMEOUT_MS,
  POOL_IDLE_TIMEOUT_MS,
  PrismaService,
  poolOptions,
  requireDatabaseUrl,
  statementTimeoutMs,
} from './prisma.service';
import { MissingRlsContextError } from './rls-client';

describe('poolOptions', () => {
  it('usa os padrões sem variáveis', () => {
    expect(poolOptions({})).toEqual({
      max: DEFAULT_POOL_MAX,
      min: 2,
      idleTimeoutMillis: POOL_IDLE_TIMEOUT_MS,
      connectionTimeoutMillis: POOL_CONNECTION_TIMEOUT_MS,
      statement_timeout: DEFAULT_STATEMENT_TIMEOUT_MS,
    });
  });

  it('aceita o teto de conexões de DATABASE_POOL_MAX', () => {
    expect(poolOptions({ DATABASE_POOL_MAX: '25' }).max).toBe(25);
  });

  it('nunca mantém mais conexões paradas que o teto', () => {
    expect(poolOptions({ DATABASE_POOL_MAX: '1' })).toMatchObject({
      max: 1,
      min: 1,
    });
  });

  it.each(['0', '-3', '2.5', 'dez', ''])(
    'ignora o teto inválido "%s"',
    (value) => {
      expect(poolOptions({ DATABASE_POOL_MAX: value }).max).toBe(
        DEFAULT_POOL_MAX,
      );
    },
  );
});

describe('statementTimeoutMs', () => {
  it('usa o padrão de 30 s', () => {
    expect(statementTimeoutMs({})).toBe(30_000);
  });

  it('aceita DATABASE_STATEMENT_TIMEOUT_MS', () => {
    expect(statementTimeoutMs({ DATABASE_STATEMENT_TIMEOUT_MS: '5000' })).toBe(
      5000,
    );
  });

  it('ignora um valor inválido', () => {
    expect(statementTimeoutMs({ DATABASE_STATEMENT_TIMEOUT_MS: 'x' })).toBe(
      DEFAULT_STATEMENT_TIMEOUT_MS,
    );
  });
});

describe('requireDatabaseUrl', () => {
  it('devolve a URL sem espaços nas pontas', () => {
    expect(
      requireDatabaseUrl({ DATABASE_URL: '  postgresql://a:b@h/db ' }),
    ).toBe('postgresql://a:b@h/db');
  });

  it.each([undefined, '', '   '])('recusa a URL ausente (%p)', (value) => {
    expect(() => requireDatabaseUrl({ DATABASE_URL: value })).toThrow(
      'DATABASE_URL não definida',
    );
  });

  it('recusa o texto que não é URL do Postgres, sem repetir o valor', () => {
    expect(() =>
      requireDatabaseUrl({ DATABASE_URL: 'nao-e-url-segredo' }),
    ).toThrow(
      'DATABASE_URL não é uma URL válida. Use postgresql://usuario:senha@host:porta/banco.',
    );
    expect(() =>
      requireDatabaseUrl({ DATABASE_URL: 'mysql://u:p@h/db' }),
    ).toThrow('precisa começar com postgresql://');
    expect(() =>
      requireDatabaseUrl({ DATABASE_URL: 'postgresql://u:p@h:5432' }),
    ).toThrow('não diz o banco');
  });
});

describe('PrismaService', () => {
  const originalUrl = process.env.DATABASE_URL;
  let service: PrismaService;

  beforeEach(() => {
    // O pool só conecta na primeira consulta, e as consultas aqui são falsas.
    process.env.DATABASE_URL =
      'postgresql://daskclinic_app:x@127.0.0.1:1/daskclinic';
    service = new PrismaService();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await service.$disconnect();
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
  });

  // O `service` é o cliente pelo proxy do RLS, e os métodos da classe rodam
  // no cliente original. Por isso os espiões ficam no protótipo.
  function roleIs(rows: unknown[]) {
    return jest
      .spyOn(PrismaService.prototype, '$queryRaw')
      .mockResolvedValue(rows);
  }

  it('não é criado sem a DATABASE_URL', () => {
    delete process.env.DATABASE_URL;

    expect(() => new PrismaService()).toThrow('DATABASE_URL não definida');
  });

  it('sobe com um papel sem superusuário e sem BYPASSRLS', async () => {
    const query = roleIs([{ rolsuper: false, rolbypassrls: false }]);

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('não sobe com um superusuário', async () => {
    roleIs([{ rolsuper: true, rolbypassrls: false }]);

    await expect(service.onModuleInit()).rejects.toThrow(
      'A API não sobe sem o RLS: a DATABASE_URL usa um superusuário',
    );
  });

  it('não sobe com um papel com BYPASSRLS', async () => {
    roleIs([{ rolsuper: false, rolbypassrls: true }]);

    await expect(service.onModuleInit()).rejects.toThrow(
      'o papel da DATABASE_URL tem BYPASSRLS',
    );
  });

  it('não sobe sem o banco, com o motivo', async () => {
    jest
      .spyOn(PrismaService.prototype, '$queryRaw')
      .mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:1'));

    await expect(service.onModuleInit()).rejects.toThrow(
      'Sem conexão com o banco pela DATABASE_URL: connect ECONNREFUSED 127.0.0.1:1',
    );
  });

  it('explica em português o banco fora do ar', async () => {
    jest.spyOn(PrismaService.prototype, '$queryRaw').mockRejectedValue(
      Object.assign(new Error('\nInvalid `prisma.$queryRaw()` invocation:'), {
        code: 'ECONNREFUSED',
      }),
    );

    await expect(service.onModuleInit()).rejects.toThrow(
      'Sem conexão com o banco pela DATABASE_URL: o Postgres não respondeu em 127.0.0.1:1.',
    );
  });

  it('entrega o cliente pelo proxy do RLS: sem contexto, a consulta é recusada', async () => {
    const query = jest.spyOn(PrismaService.prototype, '$transaction');

    await expect(service.$queryRaw`SELECT 1`).rejects.toBeInstanceOf(
      MissingRlsContextError,
    );
    await expect(
      service.$transaction(async () => undefined),
    ).rejects.toBeInstanceOf(MissingRlsContextError);
    expect(query).not.toHaveBeenCalled();
  });

  it('com contexto, a consulta vai numa transação com os GUCs', async () => {
    const transaction = jest
      .spyOn(PrismaService.prototype, '$transaction')
      .mockResolvedValue(['gucs', [{ ok: 1 }]] as never);

    const rows = await runAsSystem(() => service.$queryRaw`SELECT 1 AS ok`);

    expect(rows).toEqual([{ ok: 1 }]);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(transaction.mock.calls[0][0] as unknown as unknown[]).toHaveLength(
      2,
    );
  });

  it('recusa o $extends, que sairia do proxy do RLS', () => {
    expect(() => service.$extends({})).toThrow(
      'O $extends criaria um cliente do Prisma sem o RLS',
    );
  });

  it('fecha as conexões quando a API desliga', async () => {
    const disconnect = jest
      .spyOn(PrismaService.prototype, '$disconnect')
      .mockResolvedValue(undefined);

    await service.onApplicationShutdown();

    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
