import type { RequestContextStore } from '../common/context/request-context';
import {
  createRlsClient,
  MissingRlsContextError,
  rlsSettings,
} from './rls-client';

/** Uma operação crua do Prisma, no cliente falso: só um marcador. */
type Op = { op: string; values?: unknown[]; args?: unknown[] };

/**
 * Cliente falso com a forma do Prisma. As operações só devolvem marcadores, e
 * a `$transaction` em lote devolve `resultado:<operação>` para cada uma.
 */
function fakeClient() {
  const raw =
    (name: string) =>
    (...args: unknown[]): Op => ({ op: name, args });
  const gucs = (_sql: TemplateStringsArray, ...values: unknown[]): Op => ({
    op: 'gucs',
    values,
  });
  const tx = {
    $queryRaw: jest.fn(gucs),
    patient: { findMany: jest.fn(raw('tx.patient.findMany')) },
  };
  const client = {
    $queryRaw: jest.fn(
      (sql: TemplateStringsArray | { sql: string }, ...values: unknown[]) =>
        Array.isArray(sql)
          ? gucs(sql as TemplateStringsArray, ...values)
          : { op: '$queryRaw', args: [sql, ...values] },
    ),
    $queryRawUnsafe: jest.fn(raw('$queryRawUnsafe')),
    $queryRawTyped: jest.fn(raw('$queryRawTyped')),
    $executeRaw: jest.fn(raw('$executeRaw')),
    $executeRawUnsafe: jest.fn(raw('$executeRawUnsafe')),
    $transaction: jest.fn(async (arg: unknown, _options?: unknown) => {
      if (typeof arg === 'function')
        return (arg as (t: unknown) => unknown)(tx);
      return (arg as Op[]).map((item) =>
        item.op === 'gucs' ? 'gucs-ok' : `resultado:${item.op}`,
      );
    }),
    $connect: jest.fn(function (this: unknown) {
      return this;
    }),
    $extends: jest.fn(),
    patient: {
      findMany: jest.fn(raw('patient.findMany')),
      count: jest.fn(raw('patient.count')),
      fields: { id: 'campo-id' },
    },
    pendingSignup: { findUnique: jest.fn(raw('pendingSignup.findUnique')) },
    options: { log: [] },
  };
  return { client, tx };
}

const FULL: RequestContextStore = {
  kind: 'request',
  userId: 'u-1',
  clinicId: 'c-1',
  platformRole: 'ATTENDANT',
  support: {
    accessId: 's-1',
    clinicId: 'c-1',
    staffId: 'u-2',
    viewedAsUserId: 'u-1',
  },
};

/** O cliente pelo proxy, como o código da API o vê. */
interface RlsView {
  patient: {
    findMany(...args: unknown[]): Promise<unknown>;
    count(...args: unknown[]): Promise<unknown>;
    fields: unknown;
  };
  pendingSignup: { findUnique(...args: unknown[]): unknown };
  $queryRaw(...args: unknown[]): Promise<unknown>;
  $queryRawUnsafe(...args: unknown[]): Promise<unknown>;
  $queryRawTyped(...args: unknown[]): Promise<unknown>;
  $executeRaw(...args: unknown[]): Promise<unknown>;
  $executeRawUnsafe(...args: unknown[]): Promise<unknown>;
  $transaction(arg: unknown, options?: unknown): Promise<unknown>;
  $connect(): unknown;
  $extends(extension: unknown): unknown;
  options: unknown;
}

/** `null` monta o proxy sem contexto, como fora de uma requisição. */
function setup(initial: RequestContextStore | null = FULL) {
  let store: RequestContextStore | undefined = initial ?? undefined;
  const { client, tx } = fakeClient();
  const rls = createRlsClient(client, {
    getStore: () => store,
    delegates: new Set(['patient']),
  }) as unknown as RlsView;
  return {
    client,
    tx,
    rls,
    setStore: (next: RequestContextStore | undefined) => {
      store = next;
    },
  };
}

/** Os valores dos GUCs da primeira operação da última transação em lote. */
function gucValues(client: ReturnType<typeof fakeClient>['client']) {
  const batch = client.$transaction.mock.calls.at(-1)?.[0] as Op[];
  return batch[0].values;
}

describe('rlsSettings', () => {
  it.each<[string, RequestContextStore, string[]]>([
    ['requisição sem ninguém', { kind: 'request' }, ['', '', '', 'false']],
    [
      'requisição completa, no acesso de suporte',
      FULL,
      ['u-1', 'c-1', 'ATTENDANT', 'true'],
    ],
    [
      'sistema',
      { kind: 'system', platformRole: 'SYSTEM' },
      ['', '', 'SYSTEM', 'false'],
    ],
    ['clínica', { kind: 'clinic', clinicId: 'c-9' }, ['', 'c-9', '', 'false']],
    ['usuário', { kind: 'user', userId: 'u-9' }, ['u-9', '', '', 'false']],
  ])('%s', (_name, store, expected) => {
    const s = rlsSettings(store);

    expect([s.userId, s.clinicId, s.platformRole, s.supportAccess]).toEqual(
      expected,
    );
  });
});

describe('createRlsClient', () => {
  it('a operação de um modelo roda numa transação, com os GUCs primeiro', async () => {
    const { client, rls } = setup();

    const result = await rls.patient.findMany({ where: { id: 'x' } });

    expect(result).toBe('resultado:patient.findMany');
    expect(client.$transaction).toHaveBeenCalledTimes(1);
    const [batch] = client.$transaction.mock.calls[0] as [Op[]];
    expect(batch.map((item) => item.op)).toEqual(['gucs', 'patient.findMany']);
    expect(batch[1].args).toEqual([{ where: { id: 'x' } }]);
    expect(gucValues(client)).toEqual(['u-1', 'c-1', 'ATTENDANT', 'true']);
  });

  it('os GUCs vão por parâmetro, e o SQL só tem o set_config de cada um', async () => {
    const { client, rls } = setup();

    await rls.patient.count();

    const [sql] = client.$queryRaw.mock.calls[0] as [TemplateStringsArray];
    const text = sql.join('?').replace(/\s+/g, ' ').trim();
    expect(text).toBe(
      "SELECT set_config('app.user_id', ?, true) AS user_id, set_config('app.clinic_id', ?, true) AS clinic_id, set_config('app.platform_role', ?, true) AS platform_role, set_config('app.support_access', ?, true) AS support_access",
    );
  });

  it('a operação só roda no await, uma vez só', async () => {
    const { client, rls } = setup();

    const pending = rls.patient.findMany();
    expect(client.$transaction).not.toHaveBeenCalled();

    await pending;
    await pending;
    await pending.then((value: unknown) => value);

    expect(client.$transaction).toHaveBeenCalledTimes(1);
  });

  it('vale o contexto de quando a operação foi criada', async () => {
    const { client, rls, setStore } = setup({
      kind: 'clinic',
      clinicId: 'c-a',
    });

    const pending = rls.patient.findMany();
    setStore({ kind: 'clinic', clinicId: 'c-b' });
    await pending;

    expect(gucValues(client)).toEqual(['', 'c-a', '', 'false']);
  });

  it('catch e finally também rodam a operação', async () => {
    const { client, rls } = setup();
    client.$transaction.mockRejectedValueOnce(new Error('falhou no banco'));
    const onFinally = jest.fn();

    const caught = await rls.patient
      .findMany()
      .catch((err: Error) => err.message);
    await rls.patient.findMany().finally(onFinally);

    expect(caught).toBe('falhou no banco');
    expect(onFinally).toHaveBeenCalledTimes(1);
  });

  it('o modelo do tipo T passa direto, sem transação', () => {
    const { client, rls } = setup();

    const result = rls.pendingSignup.findUnique({ where: { tokenHash: 'h' } });

    expect(result).toEqual({
      op: 'pendingSignup.findUnique',
      args: [{ where: { tokenHash: 'h' } }],
    });
    expect(client.$transaction).not.toHaveBeenCalled();
  });

  it('o que não é método do modelo passa direto', () => {
    const { rls } = setup();

    expect(rls.patient.fields).toEqual({ id: 'campo-id' });
    expect(rls.patient).toBe(rls.patient);
  });

  it.each([
    '$queryRawUnsafe',
    '$queryRawTyped',
    '$executeRaw',
    '$executeRawUnsafe',
  ] as const)('o SQL cru (%s) recebe os GUCs', async (method) => {
    const { client, rls } = setup();

    const result = await rls[method]('SELECT 1', 2);

    expect(result).toBe(`resultado:${method}`);
    const [batch] = client.$transaction.mock.calls[0] as [Op[]];
    expect(batch.map((item) => item.op)).toEqual(['gucs', method]);
    expect(batch[1].args).toEqual(['SELECT 1', 2]);
  });

  it('o $queryRaw direto também recebe os GUCs', async () => {
    const { client, rls } = setup();
    const query = { sql: 'SELECT 1' };

    const result = await rls.$queryRaw(query);

    expect(result).toBe('resultado:$queryRaw');
    expect(client.$transaction).toHaveBeenCalledTimes(1);
  });

  it('a transação interativa grava os GUCs no tx antes do callback', async () => {
    const { client, tx, rls } = setup({ kind: 'user', userId: 'u-7' });
    const order: string[] = [];
    tx.$queryRaw.mockImplementationOnce((_sql, ...values: unknown[]) => {
      order.push('gucs');
      return { op: 'gucs', values };
    });

    const result = await rls.$transaction(
      async (t: unknown) => {
        order.push('callback');
        expect(t).toBe(tx);
        return 'feito';
      },
      { timeout: 9000 },
    );

    expect(result).toBe('feito');
    expect(order).toEqual(['gucs', 'callback']);
    expect(tx.$queryRaw.mock.calls[0].slice(1)).toEqual([
      'u-7',
      '',
      '',
      'false',
    ]);
    expect(client.$transaction.mock.calls[0][1]).toEqual({ timeout: 9000 });
  });

  it('a transação em lote usa as operações cruas e devolve sem os GUCs', async () => {
    const { client, rls } = setup();
    const unwrapped: Op = { op: 'sem-proxy' };

    const result = await rls.$transaction(
      [rls.patient.findMany(), rls.patient.count(), unwrapped],
      { isolationLevel: 'Serializable' },
    );

    expect(result).toEqual([
      'resultado:patient.findMany',
      'resultado:patient.count',
      'resultado:sem-proxy',
    ]);
    expect(client.$transaction).toHaveBeenCalledTimes(1);
    const [batch, options] = client.$transaction.mock.calls[0] as [
      Op[],
      unknown,
    ];
    expect(batch.map((item) => item.op)).toEqual([
      'gucs',
      'patient.findMany',
      'patient.count',
      'sem-proxy',
    ]);
    expect(options).toEqual({ isolationLevel: 'Serializable' });
  });

  describe('sem contexto', () => {
    it('recusa a operação de um modelo, sem ir ao banco', async () => {
      const { client, rls } = setup(null);

      await expect(rls.patient.findMany()).rejects.toBeInstanceOf(
        MissingRlsContextError,
      );
      expect(client.$transaction).not.toHaveBeenCalled();
      expect(client.$queryRaw).not.toHaveBeenCalled();
    });

    it('recusa o SQL cru e as duas formas de transação', async () => {
      const { client, rls } = setup(null);
      const callback = jest.fn();

      await expect(
        rls.$executeRawUnsafe('DELETE FROM x'),
      ).rejects.toBeInstanceOf(MissingRlsContextError);
      await expect(rls.$transaction(callback)).rejects.toBeInstanceOf(
        MissingRlsContextError,
      );
      await expect(rls.$transaction([])).rejects.toBeInstanceOf(
        MissingRlsContextError,
      );
      expect(callback).not.toHaveBeenCalled();
      expect(client.$transaction).not.toHaveBeenCalled();
    });

    it('a mensagem diz como corrigir', async () => {
      const { rls } = setup(null);

      await expect(rls.patient.count()).rejects.toThrow(
        'Consulta ao banco sem o contexto do RLS. Fora de uma requisição, rode o código dentro de runAsSystem(), runAsClinic() ou runAsUser().',
      );
    });

    it('a operação criada sem contexto e nunca usada não deixa erro solto', async () => {
      const { rls } = setup(null);
      const unhandled = jest.fn();
      process.on('unhandledRejection', unhandled);

      try {
        void rls.patient.findMany();
        await new Promise((resolve) => setImmediate(resolve));
        expect(unhandled).not.toHaveBeenCalled();
      } finally {
        process.off('unhandledRejection', unhandled);
      }
    });

    it('o modelo do tipo T continua passando direto', () => {
      const { rls } = setup(null);

      expect(rls.pendingSignup.findUnique()).toEqual({
        op: 'pendingSignup.findUnique',
        args: [],
      });
    });
  });

  it('recusa o $extends, que criaria um cliente sem o RLS', () => {
    const { client, rls } = setup();

    expect(() => rls.$extends({})).toThrow(
      'O $extends criaria um cliente do Prisma sem o RLS',
    );
    expect(client.$extends).not.toHaveBeenCalled();
  });

  it('um modelo que o cliente gerado não tem continua sem existir', () => {
    const { rls } = setup();

    expect((rls as unknown as Record<string, unknown>).clinic).toBeUndefined();
  });

  it('uma transação que não é função nem lote fica para o Prisma recusar', async () => {
    const { client, rls } = setup();
    client.$transaction.mockRejectedValueOnce(new Error('recusada'));

    await expect(rls.$transaction('errada')).rejects.toThrow('recusada');
  });

  it('o resto do cliente passa direto, ligado ao cliente original', () => {
    const { client, rls } = setup();

    expect(rls.$connect()).toBe(client);
    expect(rls.options).toBe(client.options);
    expect((rls as object).constructor).toBe(client.constructor);
  });
});
