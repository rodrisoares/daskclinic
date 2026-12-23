import {
  catalogTableRules,
  findRlsProblems,
  hasSecurityInvoker,
  readRlsSnapshot,
  type RlsPolicyRow,
  type RlsRelation,
  type RlsSnapshot,
  type ForeignKeyRow,
  type RlsTableRules,
} from './rls-check';
import { RLS_CATALOG } from './rls-catalog';
import { expectedPolicies, type RlsGuardedType } from './rls-policies';

/** Uma tabela com RLS ligado e forçado, sem gatilho e sem permissões extras. */
function table(
  name: string,
  overrides: Partial<RlsRelation> = {},
): RlsRelation {
  return {
    name,
    kind: 'table',
    rls: true,
    forced: true,
    securityInvoker: false,
    columns: ['id', 'clinicId'],
    insertOnlyTrigger: false,
    appRoleWrites: [],
    ...overrides,
  };
}

/** As políticas do tipo, como o banco as devolveria. */
function policiesOf(
  name: string,
  type: RlsGuardedType,
  keyColumn?: string | null,
): RlsPolicyRow[] {
  return expectedPolicies(type, keyColumn).map((policy) => ({
    ...policy,
    table: name,
    permissive: true,
    roles: ['public'],
  }));
}

function rules(overrides: Partial<RlsTableRules> = {}): RlsTableRules {
  return {
    types: {},
    keyColumns: {},
    ownRules: {},
    insertOnly: [],
    personalByClinic: [],
    ...overrides,
  };
}

const snapshot = (
  relations: RlsRelation[],
  policies: RlsPolicyRow[] = [],
  extra: Partial<RlsSnapshot> = {},
): RlsSnapshot => ({
  relations,
  policies,
  foreignKeys: [],
  securityDefinerFunctions: [],
  ...extra,
});

describe('findRlsProblems', () => {
  it('não acha nada num banco sem tabelas, só com o histórico do Prisma', () => {
    const migrations = table('_prisma_migrations', {
      rls: false,
      forced: false,
      columns: ['id', 'checksum'],
    });

    expect(findRlsProblems(snapshot([migrations]), rules())).toEqual([]);
  });

  it('aceita uma tabela de cada tipo com a política certa', () => {
    const types: [string, RlsGuardedType, string[]][] = [
      ['Patient', 'C', ['id', 'clinicId']],
      ['Anamnesis', 'CC', ['id', 'clinicId']],
      ['Subscription', 'CP', ['id', 'clinicId']],
      ['Session', 'U', ['id', 'userId']],
      ['PriceTable', 'P', ['id']],
      ['Coupon', 'PO', ['id']],
    ];
    const relations = types.map(([name, , columns]) =>
      table(name, { columns }),
    );
    const policies = types.flatMap(([name, type]) => policiesOf(name, type));
    const tokens = table('PendingSignup', {
      rls: false,
      forced: false,
      columns: ['id', 'email'],
    });

    expect(
      findRlsProblems(
        snapshot([...relations, tokens], policies),
        rules({
          types: {
            ...Object.fromEntries(types.map(([name, type]) => [name, type])),
            PendingSignup: 'T',
          },
        }),
      ),
    ).toEqual([]);
  });

  it('aponta a tabela fora do catálogo', () => {
    expect(findRlsProblems(snapshot([table('Patient')]), rules())).toEqual([
      'Patient: tabela fora do RLS_CATALOG. Todo modelo entra lá, com o tipo, e a política do tipo vai na migration',
    ]);
  });

  it('aponta o modelo do catálogo sem tabela no banco', () => {
    expect(
      findRlsProblems(snapshot([]), rules({ types: { Patient: 'C' } })),
    ).toEqual([
      'Patient: está no RLS_CATALOG (tipo C), mas a tabela não existe no banco. Falta a migration?',
    ]);
  });

  it('aponta a tabela sem ENABLE, sem FORCE e sem política', () => {
    const problems = findRlsProblems(
      snapshot([table('Patient', { rls: false, forced: false })]),
      rules({ types: { Patient: 'C' } }),
    );

    expect(problems[0]).toBe('Patient: sem ENABLE ROW LEVEL SECURITY');
    expect(problems[1]).toBe('Patient: sem FORCE ROW LEVEL SECURITY');
    expect(problems[2]).toMatch(
      /^Patient: política diferente da do tipo C\n {2}no banco: {2}\[\]\n {2}esperada: \[\{"name":"rls_all"/,
    );
    expect(problems).toHaveLength(3);
  });

  it('aponta o RLS ligado sem FORCE, que deixa o dono da tabela passar', () => {
    expect(
      findRlsProblems(
        snapshot(
          [table('Patient', { forced: false })],
          policiesOf('Patient', 'C'),
        ),
        rules({ types: { Patient: 'C' } }),
      ),
    ).toEqual(['Patient: sem FORCE ROW LEVEL SECURITY']);
  });

  it('aponta a política de outro tipo, como uma C numa tabela CC', () => {
    const [problem, ...rest] = findRlsProblems(
      snapshot([table('Anamnesis')], policiesOf('Anamnesis', 'C')),
      rules({ types: { Anamnesis: 'CC' } }),
    );

    expect(rest).toEqual([]);
    expect(problem).toContain('Anamnesis: política diferente da do tipo CC');
    expect(problem).toContain('NOT app_support_access()');
  });

  it('aponta uma política a mais ao lado das do tipo', () => {
    const extra: RlsPolicyRow = {
      table: 'Patient',
      name: 'libera_tudo',
      cmd: 'SELECT',
      using: 'true',
      check: null,
      permissive: true,
      roles: ['public'],
    };

    expect(
      findRlsProblems(
        snapshot([table('Patient')], [...policiesOf('Patient', 'C'), extra]),
        rules({ types: { Patient: 'C' } }),
      )[0],
    ).toContain('"name":"libera_tudo"');
  });

  it('ignora a diferença de espaços e de ordem das políticas', () => {
    const [read, write] = policiesOf('Subscription', 'CP');
    const spaced = {
      ...read,
      using: `  ${read.using!.replace(/ /g, '\n  ')} `,
    };

    expect(
      findRlsProblems(
        snapshot([table('Subscription')], [write, spaced]),
        rules({ types: { Subscription: 'CP' } }),
      ),
    ).toEqual([]);
  });

  it('aponta a política RESTRICTIVE e a que vale só para um papel', () => {
    const [policy] = policiesOf('Patient', 'C');

    expect(
      findRlsProblems(
        snapshot(
          [table('Patient')],
          [{ ...policy, permissive: false, roles: ['daskclinic_app'] }],
        ),
        rules({ types: { Patient: 'C' } }),
      ),
    ).toEqual([
      'Patient: a política rls_all é RESTRICTIVE, e as do catálogo são PERMISSIVE',
      'Patient: a política rls_all vale só para daskclinic_app, e as do catálogo valem para todos os papéis (public)',
    ]);
  });

  it('aponta a falta da coluna do dono', () => {
    const problems = findRlsProblems(
      snapshot(
        [table('Session', { columns: ['id'] })],
        policiesOf('Session', 'U'),
      ),
      rules({ types: { Session: 'U' } }),
    );

    expect(problems).toEqual([
      'Session: sem a coluna "userId", que a regra do tipo U usa',
    ]);
  });

  it('usa a coluna do dono do RLS_KEY_COLUMNS', () => {
    const clinic = table('Clinic', { columns: ['id', 'name'] });

    expect(
      findRlsProblems(
        snapshot([clinic], policiesOf('Clinic', 'CP', 'id')),
        rules({ types: { Clinic: 'CP' }, keyColumns: { Clinic: 'id' } }),
      ),
    ).toEqual([]);
    expect(
      findRlsProblems(
        snapshot([clinic], policiesOf('Clinic', 'CP', 'id')),
        rules({ types: { Clinic: 'CP' } }),
      )[0],
    ).toBe('Clinic: sem a coluna "clinicId", que a regra do tipo CP usa');
  });

  it('confere a regra própria no lugar da do tipo', () => {
    const own = [
      { name: 'colegas', cmd: 'SELECT' as const, using: 'true', check: null },
    ];
    const relation = table('User', { columns: ['id', 'email'] });
    const ownRules = { User: own };
    const asRows = own.map((p) => ({
      ...p,
      table: 'User',
      permissive: true,
      roles: ['public'],
    }));

    expect(
      findRlsProblems(
        snapshot([relation], asRows),
        rules({ types: { User: 'U' }, ownRules }),
      ),
    ).toEqual([]);
    expect(
      findRlsProblems(
        snapshot([relation], policiesOf('User', 'U', 'id')),
        rules({ types: { User: 'U' }, ownRules }),
      )[0],
    ).toContain('User: política diferente da regra própria (RLS_OWN_RULES)');
  });

  it('exige o tipo T sem RLS e sem política', () => {
    const token = table('PublicLinkToken', { columns: ['id', 'clinicId'] });
    const [policy] = policiesOf('PublicLinkToken', 'C');

    expect(
      findRlsProblems(
        snapshot([token], [policy]),
        rules({ types: { PublicLinkToken: 'T' } }),
      ),
    ).toEqual([
      'PublicLinkToken: tipo T com RLS ligado. Sem GUCs, as consultas do token voltariam vazias',
      'PublicLinkToken: tipo T com política, e ele fica sem RLS',
    ]);
    expect(
      findRlsProblems(
        snapshot([{ ...token, rls: false, forced: false }]),
        rules({ types: { PublicLinkToken: 'T' } }),
      ),
    ).toEqual([]);
  });

  it.each(['U', 'P'] as const)(
    'recusa clinicId numa tabela do tipo %s',
    (type) => {
      const relation = table('Mistake', {
        columns: ['id', 'clinicId', 'userId'],
      });

      expect(
        findRlsProblems(
          snapshot([relation], policiesOf('Mistake', type)),
          rules({ types: { Mistake: type } }),
        ),
      ).toEqual([
        `Mistake: tem "clinicId", mas é do tipo ${type}. Tabela com dados de clínica é C, CC ou CP (ou T, se for por token; ou PO, se só a plataforma lê)`,
      ]);
    },
  );

  it('aceita clinicId numa tabela da pessoa que está na lista', () => {
    const relation = table('Bell', { columns: ['id', 'clinicId', 'userId'] });

    expect(
      findRlsProblems(
        snapshot([relation], policiesOf('Bell', 'U')),
        rules({ types: { Bell: 'U' }, personalByClinic: ['Bell'] }),
      ),
    ).toEqual([]);
  });

  it('aceita clinicId numa tabela do tipo PO, que só a plataforma lê', () => {
    const relation = table('PlatformNote', {
      columns: ['id', 'clinicId', 'createdById'],
    });

    expect(
      findRlsProblems(
        snapshot([relation], policiesOf('PlatformNote', 'PO')),
        rules({ types: { PlatformNote: 'PO' } }),
      ),
    ).toEqual([]);
  });

  describe('tabelas só de inclusão', () => {
    const audit = (overrides: Partial<RlsRelation>) =>
      snapshot([table('AuditLog', overrides)], policiesOf('AuditLog', 'C'));

    it('aceitam o gatilho e o papel sem UPDATE e DELETE', () => {
      expect(
        findRlsProblems(
          audit({ insertOnlyTrigger: true }),
          rules({ types: { AuditLog: 'C' }, insertOnly: ['AuditLog'] }),
        ),
      ).toEqual([]);
    });

    it('apontam a falta do gatilho e as permissões que sobraram', () => {
      expect(
        findRlsProblems(
          audit({ appRoleWrites: ['UPDATE', 'DELETE'] }),
          rules({ types: { AuditLog: 'C' }, insertOnly: ['AuditLog'] }),
        ),
      ).toEqual([
        'AuditLog: só de inclusão, mas sem o gatilho que recusa UPDATE e DELETE (make_insert_only)',
        'AuditLog: só de inclusão, mas o papel da API ainda tem UPDATE, DELETE',
      ]);
    });

    it('apontam o gatilho numa tabela fora da lista', () => {
      expect(
        findRlsProblems(
          audit({ insertOnlyTrigger: true }),
          rules({ types: { AuditLog: 'C' } }),
        ),
      ).toEqual([
        'AuditLog: tem o gatilho das tabelas só de inclusão, mas está fora do INSERT_ONLY_MODELS',
      ]);
    });
  });

  it('exige security_invoker nas visões e recusa visão materializada', () => {
    expect(
      findRlsProblems(
        snapshot([
          table('agenda_view', { kind: 'view', rls: false, forced: false }),
          table('safe_view', { kind: 'view', securityInvoker: true }),
          table('totals', { kind: 'materialized-view' }),
        ]),
        rules(),
      ),
    ).toEqual([
      'agenda_view: visão sem security_invoker. Ela lê as tabelas com as permissões do dono e passa por cima do RLS',
      'totals: visão materializada, que não tem RLS. O papel da API leria todas as clínicas',
    ]);
  });

  it('confere as listas do catálogo', () => {
    const problems = findRlsProblems(
      snapshot(
        [
          table('PriceTable', { columns: ['id'] }),
          table('PendingSignup', { rls: false, forced: false }),
        ],
        policiesOf('PriceTable', 'P'),
      ),
      rules({
        types: { PriceTable: 'P', PendingSignup: 'T' },
        keyColumns: { Ghost: 'id', PendingSignup: 'id', PriceTable: 'id' },
        ownRules: { Other: [] },
        insertOnly: ['Missing'],
      }),
    );

    expect(problems).toEqual([
      'PriceTable: O tipo P não tem coluna de dono.',
      'Ghost: está no RLS_KEY_COLUMNS, mas fora do RLS_CATALOG',
      'PendingSignup: está no RLS_KEY_COLUMNS, mas é do tipo T, que fica sem RLS',
      'Other: está no RLS_OWN_RULES, mas fora do RLS_CATALOG',
      'Missing: está no INSERT_ONLY_MODELS, mas fora do RLS_CATALOG',
      'PriceTable: está no RLS_KEY_COLUMNS ("id"), mas o tipo P não tem coluna de dono',
    ]);
  });
});

describe('chaves estrangeiras entre tabelas da clínica', () => {
  const types = {
    Clinic: 'CP',
    Patient: 'C',
    Appointment: 'C',
    Anamnesis: 'CC',
    User: 'U',
    PublicLinkToken: 'T',
  } as const;
  const relations = [
    table('Clinic', { columns: ['id', 'name'] }),
    table('Patient'),
    table('Appointment', {
      columns: ['id', 'clinicId', 'patientId', 'createdById'],
    }),
    table('Anamnesis', { columns: ['id', 'clinicId', 'patientId'] }),
    table('User', { columns: ['id', 'email'] }),
    table('PublicLinkToken', { rls: false, forced: false }),
  ];
  const policies = [
    ...policiesOf('Clinic', 'CP', 'id'),
    ...policiesOf('Patient', 'C'),
    ...policiesOf('Appointment', 'C'),
    ...policiesOf('Anamnesis', 'CC'),
    ...policiesOf('User', 'U', 'id'),
  ];
  const fkRules = rules({
    types,
    keyColumns: { Clinic: 'id', User: 'id' },
  });
  const fk = (
    tableName: string,
    columns: string[],
    refTable: string,
    refColumns: string[],
  ): ForeignKeyRow => ({
    table: tableName,
    name: `${tableName}_${columns.join('_')}_fkey`,
    columns,
    refTable,
    refColumns,
  });
  const problemsOf = (foreignKeys: ForeignKeyRow[]) =>
    findRlsProblems(snapshot(relations, policies, { foreignKeys }), fkRules);

  it('aceitam a chave com a clínica junto, a ligação com a Clinic e as com tabelas fora da clínica', () => {
    expect(
      problemsOf([
        fk('Patient', ['clinicId'], 'Clinic', ['id']),
        fk('Appointment', ['clinicId', 'patientId'], 'Patient', [
          'clinicId',
          'id',
        ]),
        fk('Anamnesis', ['patientId', 'clinicId'], 'Patient', [
          'id',
          'clinicId',
        ]),
        fk('Appointment', ['createdById'], 'User', ['id']),
        fk('PublicLinkToken', ['clinicId'], 'Clinic', ['id']),
      ]),
    ).toEqual([]);
  });

  it('apontam a chave só com o id, e dizem como fica', () => {
    expect(
      problemsOf([fk('Appointment', ['patientId'], 'Patient', ['id'])]),
    ).toEqual([
      'Appointment: a chave estrangeira Appointment_patientId_fkey ("patientId" → Patient ("id")) não leva a clínica. Use ("clinicId", "patientId") → Patient ("clinicId", "id"), senão uma clínica liga registros de outra',
    ]);
  });

  it('apontam a chave com a clínica ligada à coluna errada', () => {
    const [problem] = problemsOf([
      fk('Appointment', ['clinicId', 'patientId'], 'Patient', [
        'id',
        'clinicId',
      ]),
    ]);

    expect(problem).toContain('não leva a clínica');
  });

  it('apontam a chave entre uma CC e uma C', () => {
    expect(
      problemsOf([fk('Anamnesis', ['patientId'], 'Patient', ['id'])])[0],
    ).toContain('Anamnesis: a chave estrangeira');
  });
});

describe('funções SECURITY DEFINER', () => {
  it('são apontadas, menos as da lista com o motivo', () => {
    const securityDefinerFunctions = ['fx_leak()', 'audit_insert(text)'];

    expect(
      findRlsProblems(snapshot([], [], { securityDefinerFunctions }), rules(), {
        'audit_insert(text)': 'grava a auditoria sem dar INSERT ao papel',
      }),
    ).toEqual([
      'fx_leak(): função SECURITY DEFINER. Ela roda com os poderes do dono e passa por cima do RLS. Use SECURITY INVOKER, ou ponha no ALLOWED_SECURITY_DEFINER com o motivo',
    ]);
  });

  it('a lista padrão está vazia', () => {
    expect(
      findRlsProblems(
        snapshot([], [], { securityDefinerFunctions: ['f()'] }),
        rules(),
      ),
    ).toHaveLength(1);
  });
});

describe('catalogTableRules', () => {
  it('troca o nome do modelo pelo da tabela, quando há @@map', () => {
    const own = [
      { name: 'x', cmd: 'ALL' as const, using: 'true', check: 'true' },
    ];

    expect(
      catalogTableRules(
        [
          { name: 'Clinic', dbName: null },
          { name: 'AuditLog', dbName: 'audit_log' },
        ],
        { Clinic: 'CP', AuditLog: 'C' },
        { Clinic: 'id', AuditLog: undefined },
        { AuditLog: own },
        ['AuditLog'],
        ['AuditLog'],
      ),
    ).toEqual({
      types: { Clinic: 'CP', audit_log: 'C' },
      keyColumns: { Clinic: 'id' },
      ownRules: { audit_log: own },
      insertOnly: ['audit_log'],
      personalByClinic: ['audit_log'],
    });
  });

  it('o padrão é o catálogo do rls-catalog.ts', () => {
    expect(catalogTableRules().types).toEqual(RLS_CATALOG);
  });
});

describe('hasSecurityInvoker', () => {
  it.each([
    [null, false],
    [[], false],
    [['security_barrier=true'], false],
    [['security_invoker=true'], true],
    [['security_invoker=on'], true],
    [['security_invoker=1'], true],
    [['security_invoker=TRUE'], true],
    [['security_invoker=false'], false],
    [['security_invoker'], false],
    [['check_option=local', 'security_invoker=yes'], true],
  ])('%p → %p', (options, expected) => {
    expect(hasSecurityInvoker(options)).toBe(expected);
  });
});

describe('readRlsSnapshot', () => {
  it('lê as tabelas e as políticas e converte o tipo e as opções', async () => {
    const query = jest
      .fn<Promise<{ rows: unknown[] }>, [string, unknown[]?]>()
      .mockResolvedValueOnce({
        rows: [
          {
            name: 'Patient',
            relkind: 'r',
            rls: true,
            forced: true,
            options: null,
            columns: ['id', 'clinicId'],
            insertOnlyTrigger: false,
            appRoleWrites: ['UPDATE', 'DELETE'],
          },
          {
            name: 'agenda',
            relkind: 'v',
            rls: false,
            forced: false,
            options: ['security_invoker=true'],
            columns: ['id'],
            insertOnlyTrigger: false,
            appRoleWrites: [],
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            table: 'Patient',
            name: 'rls_all',
            cmd: 'ALL',
            permissive: 'PERMISSIVE',
            roles: ['public'],
            using: 'u',
            check: 'c',
          },
        ],
      });

    query
      .mockResolvedValueOnce({
        rows: [
          {
            table: 'Appointment',
            name: 'fk',
            columns: ['clinicId', 'patientId'],
            refTable: 'Patient',
            refColumns: ['clinicId', 'id'],
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ signature: 'fx_leak()' }] });

    const result = await readRlsSnapshot({ query } as never, 'daskclinic_app');

    expect(query.mock.calls[0][1]).toEqual(['daskclinic_app']);
    expect(
      result.relations.map((r) => [r.name, r.kind, r.securityInvoker]),
    ).toEqual([
      ['Patient', 'table', false],
      ['agenda', 'view', true],
    ]);
    expect(result.relations[0].appRoleWrites).toEqual(['UPDATE', 'DELETE']);
    expect(result.policies).toEqual([
      {
        table: 'Patient',
        name: 'rls_all',
        cmd: 'ALL',
        permissive: true,
        roles: ['public'],
        using: 'u',
        check: 'c',
      },
    ]);
    expect(result.foreignKeys[0].refColumns).toEqual(['clinicId', 'id']);
    expect(result.securityDefinerFunctions).toEqual(['fx_leak()']);
    expect(query).toHaveBeenCalledTimes(4);
  });
});
