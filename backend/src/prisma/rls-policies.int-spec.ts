import type { Client } from 'pg';
import { appRoleAccessStatements } from '../database/app-role';
import {
  TEST_APP_ROLE,
  TEST_DATABASE_NAME,
} from '../test/integration/test-database';
import {
  connectTestClient,
  inRollback,
  sqlState,
} from '../test/integration/test-pg';
import type { RlsGuardedType } from './rls-policies';

/**
 * As funções `enable_rls()` e `make_insert_only()` no banco de teste. Como
 * ainda não há tabelas de verdade, cada teste cria tabelas provisórias numa
 * transação que volta atrás, liga a política do tipo e lê e grava com o papel
 * dos testes (o mesmo acesso do papel da API), em cada contexto da API.
 */

const CLINIC_A = '11111111-1111-4111-8111-111111111111';
const CLINIC_B = '22222222-2222-4222-8222-222222222222';
const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const STAFF = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

/** Os GUCs de cada contexto, como o proxy do RLS os grava. */
interface Context {
  user?: string;
  clinic?: string;
  role?: 'SUPER_ADMIN' | 'ATTENDANT' | 'SYSTEM';
  support?: true;
}

const CONTEXTS = {
  'sem contexto (antes do login)': {},
  'clínica A': { user: USER_A, clinic: CLINIC_A },
  'clínica B': { user: USER_B, clinic: CLINIC_B },
  'ver como na clínica A': { user: STAFF, clinic: CLINIC_A, support: true },
  SUPER_ADMIN: { user: STAFF, role: 'SUPER_ADMIN' },
  ATTENDANT: { user: STAFF, role: 'ATTENDANT' },
  'SYSTEM (runAsSystem)': { role: 'SYSTEM' },
  'runAsClinic(A)': { clinic: CLINIC_A },
  'runAsUser(A)': { user: USER_A },
} as const satisfies Record<string, Context>;

type ContextName = keyof typeof CONTEXTS;

/**
 * As linhas que cada contexto lê e grava. Nas tabelas com dono, a linha `a` é
 * da clínica A (ou do usuário A, no tipo U) e a `b` é da B. Nas tabelas da
 * plataforma (P e PO), há só a linha `x`.
 */
interface Access {
  read: string;
  write: string;
}

const same = (rows: string): Access => ({ read: rows, write: rows });

const EXPECTED: Record<RlsGuardedType, Record<ContextName, Access>> = {
  C: {
    'sem contexto (antes do login)': same(''),
    'clínica A': same('a'),
    'clínica B': same('b'),
    'ver como na clínica A': same('a'),
    SUPER_ADMIN: same(''),
    ATTENDANT: same(''),
    'SYSTEM (runAsSystem)': same(''),
    'runAsClinic(A)': same('a'),
    'runAsUser(A)': same(''),
  },
  CC: {
    'sem contexto (antes do login)': same(''),
    'clínica A': same('a'),
    'clínica B': same('b'),
    'ver como na clínica A': same(''),
    SUPER_ADMIN: same(''),
    ATTENDANT: same(''),
    'SYSTEM (runAsSystem)': same(''),
    'runAsClinic(A)': same('a'),
    'runAsUser(A)': same(''),
  },
  CP: {
    'sem contexto (antes do login)': same(''),
    'clínica A': same('a'),
    'clínica B': same('b'),
    'ver como na clínica A': same('a'),
    SUPER_ADMIN: same('ab'),
    ATTENDANT: { read: 'ab', write: '' },
    'SYSTEM (runAsSystem)': same('ab'),
    'runAsClinic(A)': same('a'),
    'runAsUser(A)': same(''),
  },
  U: {
    'sem contexto (antes do login)': same(''),
    'clínica A': same('a'),
    'clínica B': same('b'),
    'ver como na clínica A': same(''),
    SUPER_ADMIN: { read: 'ab', write: '' },
    ATTENDANT: { read: 'ab', write: '' },
    'SYSTEM (runAsSystem)': { read: 'ab', write: '' },
    'runAsClinic(A)': same(''),
    'runAsUser(A)': same('a'),
  },
  P: {
    'sem contexto (antes do login)': { read: 'x', write: '' },
    'clínica A': { read: 'x', write: '' },
    'clínica B': { read: 'x', write: '' },
    'ver como na clínica A': { read: 'x', write: '' },
    SUPER_ADMIN: same('x'),
    ATTENDANT: { read: 'x', write: '' },
    'SYSTEM (runAsSystem)': { read: 'x', write: '' },
    'runAsClinic(A)': { read: 'x', write: '' },
    'runAsUser(A)': { read: 'x', write: '' },
  },
  PO: {
    'sem contexto (antes do login)': same(''),
    'clínica A': same(''),
    'clínica B': same(''),
    'ver como na clínica A': same(''),
    SUPER_ADMIN: same('x'),
    ATTENDANT: same('x'),
    'SYSTEM (runAsSystem)': same('x'),
    'runAsClinic(A)': same(''),
    'runAsUser(A)': same(''),
  },
};

/** A coluna do dono e o dono das linhas `a` e `b`, por tipo. */
const OWNERS: Record<
  RlsGuardedType,
  { column: string; a: string; b: string } | null
> = {
  C: { column: 'clinicId', a: CLINIC_A, b: CLINIC_B },
  CC: { column: 'clinicId', a: CLINIC_A, b: CLINIC_B },
  CP: { column: 'clinicId', a: CLINIC_A, b: CLINIC_B },
  U: { column: 'userId', a: USER_A, b: USER_B },
  P: null,
  PO: null,
};

describe('políticas de RLS de cada tipo', () => {
  let admin: Client;

  beforeAll(async () => {
    admin = await connectTestClient();
  });

  afterAll(async () => {
    await admin.end();
  });

  /**
   * Roda o comando num savepoint e volta atrás: devolve as linhas, ou o erro.
   */
  async function attempt(
    sql: string,
    params: unknown[] = [],
  ): Promise<{ ids: string[] } | { error: unknown }> {
    await admin.query('SAVEPOINT tentativa');
    try {
      const { rows } = await admin.query<{ id: string }>(sql, params);
      await admin.query('ROLLBACK TO SAVEPOINT tentativa');
      return { ids: rows.map((r) => r.id).sort() };
    } catch (error: unknown) {
      await admin.query('ROLLBACK TO SAVEPOINT tentativa');
      return { error };
    }
  }

  const ids = (result: { ids: string[] } | { error: unknown }): string => {
    if ('error' in result) throw result.error;
    return result.ids.join('');
  };

  /** Entra como o papel dos testes com os GUCs do contexto. */
  async function enter(context: Context): Promise<void> {
    await admin.query(`SET LOCAL ROLE ${TEST_APP_ROLE}`);
    for (const [name, value] of [
      ['app.user_id', context.user ?? ''],
      ['app.clinic_id', context.clinic ?? ''],
      ['app.platform_role', context.role ?? ''],
      ['app.support_access', context.support ? 'true' : 'false'],
    ]) {
      await admin.query('SELECT set_config($1, $2, true)', [name, value]);
    }
  }

  /** Cria a tabela do tipo, com as linhas, e liga a política. */
  async function createFixture(type: RlsGuardedType): Promise<void> {
    const owner = OWNERS[type];
    if (owner) {
      await admin.query(
        `CREATE TABLE rls_fixture (id text PRIMARY KEY, "${owner.column}" text NOT NULL, note text)`,
      );
      await admin.query(
        `INSERT INTO rls_fixture VALUES ('a', $1, 'linha a'), ('b', $2, 'linha b')`,
        [owner.a, owner.b],
      );
    } else {
      await admin.query(
        'CREATE TABLE rls_fixture (id text PRIMARY KEY, note text)',
      );
      await admin.query(`INSERT INTO rls_fixture VALUES ('x', 'linha x')`);
    }
    await admin.query(`SELECT enable_rls('rls_fixture', $1)`, [type]);
  }

  /** O que o contexto consegue: ler, alterar, apagar e incluir. */
  async function accessOf(
    type: RlsGuardedType,
    context: Context,
  ): Promise<Access & { update: string; delete: string; insert: string }> {
    await enter(context);
    const read = ids(await attempt('SELECT id FROM rls_fixture'));
    const update = ids(
      await attempt(`UPDATE rls_fixture SET note = 'mudou' RETURNING id`),
    );
    const remove = ids(await attempt('DELETE FROM rls_fixture RETURNING id'));
    const owner = OWNERS[type];
    const inserted: string[] = [];
    for (const row of owner ? ['a', 'b'] : ['x']) {
      const result = owner
        ? await attempt(
            `INSERT INTO rls_fixture (id, "${owner.column}") VALUES ($1, $2) RETURNING id`,
            [`novo-${row}`, row === 'a' ? owner.a : owner.b],
          )
        : await attempt(
            `INSERT INTO rls_fixture (id) VALUES ('novo-x') RETURNING id`,
          );
      if ('ids' in result) {
        inserted.push(row);
      } else if (sqlState(result.error) !== '42501') {
        throw result.error;
      }
    }
    await admin.query('RESET ROLE');
    // A gravação vale para alterar, apagar e incluir.
    const write = [update, remove, inserted.join('')].every((v) => v === update)
      ? update
      : `alterar ${update}, apagar ${remove}, incluir ${inserted.join('')}`;
    return {
      read,
      write,
      update,
      delete: remove,
      insert: inserted.join(''),
    };
  }

  describe.each(Object.keys(EXPECTED) as RlsGuardedType[])(
    'tipo %s',
    (type) => {
      it('cada contexto lê e grava só as linhas da regra', async () => {
        const found = await inRollback(admin, async () => {
          await createFixture(type);
          const result: Record<string, Access> = {};
          for (const [name, context] of Object.entries(CONTEXTS)) {
            const { read, write } = await accessOf(type, context);
            result[name] = { read, write };
          }
          return result;
        });

        expect(found).toEqual(EXPECTED[type]);
      });

      if (OWNERS[type]) {
        it('ninguém passa a própria linha para outro dono', async () => {
          const owner = OWNERS[type]!;
          const moves = await inRollback(admin, async () => {
            await createFixture(type);
            const result: Record<string, string | null> = {};
            for (const [name, context] of Object.entries(CONTEXTS)) {
              if (EXPECTED[type][name as ContextName].write !== 'a') continue;
              await enter(context);
              const moved = await attempt(
                `UPDATE rls_fixture SET "${owner.column}" = $1 WHERE id = 'a' RETURNING id`,
                [owner.b],
              );
              await admin.query('RESET ROLE');
              result[name] =
                'error' in moved ? (sqlState(moved.error) ?? '?') : null;
            }
            return result;
          });

          expect(Object.keys(moves).length).toBeGreaterThan(0);
          for (const code of Object.values(moves)) {
            expect(code).toBe('42501');
          }
        });
      }
    },
  );

  it('o dono da tabela também passa pelo RLS (FORCE), e só o superusuário não', async () => {
    const counts = await inRollback(admin, async () => {
      await createFixture('C');
      await admin.query(`ALTER TABLE rls_fixture OWNER TO ${TEST_APP_ROLE}`);
      await enter({});
      const asOwner = ids(await attempt('SELECT id FROM rls_fixture'));
      await admin.query('RESET ROLE');
      const asSuperuser = ids(await attempt('SELECT id FROM rls_fixture'));
      return { asOwner, asSuperuser };
    });

    expect(counts).toEqual({ asOwner: '', asSuperuser: 'ab' });
  });

  describe('enable_rls()', () => {
    async function errorOf(sql: string, params: unknown[] = []) {
      return inRollback(admin, async () => {
        await admin.query(
          'CREATE TABLE rls_fixture (id text, "clinicId" text, "userId" text)',
        );
        const result = await attempt(sql, params);
        return 'error' in result
          ? (result.error as Error & { code: string })
          : null;
      });
    }

    it.each([['X'], ['T'], ['c'], [null]])('recusa o tipo %p', async (type) => {
      const error = await errorOf(`SELECT enable_rls('rls_fixture', $1)`, [
        type,
      ]);

      expect(sqlState(error)).toBe('22023');
      expect(error?.message).toContain('Tipo de RLS inválido');
    });

    it('recusa a tabela sem a coluna do dono', async () => {
      const error = await errorOf(
        `SELECT enable_rls('rls_fixture', 'C', 'clinic_id')`,
      );

      expect(sqlState(error)).toBe('42703');
      expect(error?.message).toBe(
        'A tabela public.rls_fixture não tem a coluna "clinic_id", que a regra do tipo C usa.',
      );
    });

    it('recusa coluna do dono em P e PO', async () => {
      const error = await errorOf(
        `SELECT enable_rls('rls_fixture', 'PO', 'clinicId')`,
      );

      expect(sqlState(error)).toBe('22023');
    });

    it('recusa a tabela que não existe', async () => {
      const error = await errorOf(`SELECT enable_rls('nao_existe', 'C')`);

      expect(sqlState(error)).toBe('42P01');
    });

    it('pode rodar de novo, troca as políticas do tipo e mantém as outras', async () => {
      const policies = await inRollback(admin, async () => {
        await admin.query(
          'CREATE TABLE "Rls Fixture" (id text, "clinicId" text)',
        );
        await admin.query(
          `CREATE POLICY outra ON "Rls Fixture" FOR SELECT USING (false)`,
        );
        await admin.query(`SELECT enable_rls('"Rls Fixture"', 'C')`);
        await admin.query(`SELECT enable_rls('"Rls Fixture"', 'C')`);
        await admin.query(`SELECT enable_rls('"Rls Fixture"', 'CP')`);
        const { rows } = await admin.query<{ policyname: string }>(
          `SELECT policyname FROM pg_policies
            WHERE tablename = 'Rls Fixture' ORDER BY policyname`,
        );
        return rows.map((r) => r.policyname);
      });

      expect(policies).toEqual(['outra', 'rls_read', 'rls_write']);
    });

    it('usa a coluna do dono dada, como o id da Clinic', async () => {
      const read = await inRollback(admin, async () => {
        await admin.query('CREATE TABLE rls_fixture (id text, name text)');
        await admin.query(
          `INSERT INTO rls_fixture VALUES ($1, 'A'), ($2, 'B')`,
          [CLINIC_A, CLINIC_B],
        );
        await admin.query(`SELECT enable_rls('rls_fixture', 'CP', 'id')`);
        await enter({ user: USER_A, clinic: CLINIC_A });
        const { rows } = await admin.query<{ name: string }>(
          'SELECT name FROM rls_fixture',
        );
        await admin.query('RESET ROLE');
        return rows.map((r) => r.name);
      });

      expect(read).toEqual(['A']);
    });
  });

  describe('make_insert_only()', () => {
    async function privileges(table: string) {
      const { rows } = await admin.query<Record<string, boolean>>(
        `SELECT has_table_privilege($1, $2, 'SELECT') AS select,
                has_table_privilege($1, $2, 'INSERT') AS insert,
                has_table_privilege($1, $2, 'UPDATE') AS update,
                has_table_privilege($1, $2, 'DELETE') AS delete`,
        [TEST_APP_ROLE, table],
      );
      return rows[0];
    }

    it('põe o gatilho e deixa o papel da API só com SELECT e INSERT', async () => {
      const result = await inRollback(admin, async () => {
        await admin.query('CREATE TABLE rls_fixture (id int, note text)');
        const before = await privileges('rls_fixture');
        await admin.query(`SELECT make_insert_only('rls_fixture')`);
        await admin.query(`SELECT make_insert_only('rls_fixture')`);
        const after = await privileges('rls_fixture');
        const { rows } = await admin.query<{ tgname: string }>(
          `SELECT tgname FROM pg_trigger
            WHERE tgrelid = 'rls_fixture'::regclass AND NOT tgisinternal`,
        );
        await admin.query(`INSERT INTO rls_fixture VALUES (1, 'um')`);
        const update = await attempt(`UPDATE rls_fixture SET note = 'dois'`);
        return {
          before,
          after,
          triggers: rows.map((r) => r.tgname),
          update: 'error' in update ? (update.error as Error).message : null,
        };
      });

      expect(result).toEqual({
        before: { select: true, insert: true, update: true, delete: true },
        after: { select: true, insert: true, update: false, delete: false },
        triggers: ['rls_fixture_insert_only'],
        update: 'A tabela "rls_fixture" só aceita inclusão: UPDATE recusado.',
      });
    });

    it('tira também o que foi dado a PUBLIC, e o papel da API não grava', async () => {
      const result = await inRollback(admin, async () => {
        await admin.query('CREATE TABLE rls_fixture (id int)');
        await admin.query('GRANT UPDATE, DELETE ON rls_fixture TO PUBLIC');
        await admin.query(`SELECT make_insert_only('rls_fixture')`);
        await admin.query('INSERT INTO rls_fixture VALUES (1)');
        await admin.query(`SET LOCAL ROLE ${TEST_APP_ROLE}`);
        const remove = await attempt('DELETE FROM rls_fixture');
        const insert = await attempt('INSERT INTO rls_fixture VALUES (2)');
        await admin.query('RESET ROLE');
        return {
          delete: 'error' in remove ? sqlState(remove.error) : 'passou',
          insert: 'error' in insert ? sqlState(insert.error) : 'passou',
        };
      });

      expect(result).toEqual({ delete: '42501', insert: 'passou' });
    });

    it('o db:role e o preparo do banco de teste não devolvem UPDATE e DELETE', async () => {
      const after = await inRollback(admin, async () => {
        await admin.query('CREATE TABLE rls_fixture (id int)');
        await admin.query('CREATE TABLE rls_fixture_comum (id int)');
        await admin.query(`SELECT make_insert_only('rls_fixture')`);
        const { rows } = await admin.query<{ me: string }>(
          'SELECT current_user AS me',
        );
        for (const sql of appRoleAccessStatements({
          role: TEST_APP_ROLE,
          database: TEST_DATABASE_NAME,
          owner: rows[0].me,
        })) {
          await admin.query(sql);
        }
        return {
          insertOnly: await privileges('rls_fixture'),
          common: await privileges('rls_fixture_comum'),
        };
      });

      expect(after).toEqual({
        insertOnly: {
          select: true,
          insert: true,
          update: false,
          delete: false,
        },
        common: { select: true, insert: true, update: true, delete: true },
      });
    });
  });

  it('o papel da API não roda as duas funções', async () => {
    const codes = await inRollback(admin, async () => {
      await admin.query('CREATE TABLE rls_fixture (id text, "clinicId" text)');
      await admin.query(`SET LOCAL ROLE ${TEST_APP_ROLE}`);
      const enable = await attempt(`SELECT enable_rls('rls_fixture', 'C')`);
      const insertOnly = await attempt(
        `SELECT make_insert_only('rls_fixture')`,
      );
      await admin.query('RESET ROLE');
      return [enable, insertOnly].map((r) =>
        'error' in r ? sqlState(r.error) : 'passou',
      );
    });

    expect(codes).toEqual(['42501', '42501']);
  });
});
