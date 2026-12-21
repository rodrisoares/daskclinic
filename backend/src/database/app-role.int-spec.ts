import type { Client } from 'pg';
import { TEST_DATABASE_NAME } from '../test/integration/test-database';
import { connectTestClient, inRollback } from '../test/integration/test-pg';
import { appRoleStatements } from './app-role';

/**
 * Os comandos do `npm run db:role`, rodados de verdade no banco de teste para
 * um papel provisório. Tudo numa transação que volta atrás: o papel, as
 * permissões e a retirada da entrada de PUBLIC somem no fim.
 */
describe('comandos do papel da API', () => {
  const ROLE = 'daskclinic_int_role_check';
  const OTHER = 'daskclinic_int_role_other';
  let admin: Client;
  let owner: string;

  beforeAll(async () => {
    admin = await connectTestClient();
    const { rows } = await admin.query<{ me: string }>(
      'SELECT current_user AS me',
    );
    owner = rows[0].me;
  });

  afterAll(async () => {
    await admin.end();
  });

  async function apply(exists: boolean, password: string): Promise<void> {
    for (const sql of appRoleStatements({
      role: ROLE,
      password,
      database: TEST_DATABASE_NAME,
      owner,
      exists,
    })) {
      await admin.query(sql);
    }
  }

  async function check(sql: string, params: unknown[] = []): Promise<unknown> {
    const { rows } = await admin.query<{ v: unknown }>(sql, params);
    return rows[0]?.v;
  }

  it('cria o papel com login, sem poderes, e com a senha guardada em SCRAM', async () => {
    const result = await inRollback(admin, async () => {
      await apply(false, `s'enha\\com "aspas"`);
      const { rows } = await admin.query(
        `SELECT rolcanlogin, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole,
                rolreplication, rolpassword LIKE 'SCRAM-SHA-256$%' AS scram
           FROM pg_authid WHERE rolname = $1`,
        [ROLE],
      );
      return rows[0] as unknown;
    });

    expect(result).toEqual({
      rolcanlogin: true,
      rolsuper: false,
      rolbypassrls: false,
      rolcreatedb: false,
      rolcreaterole: false,
      rolreplication: false,
      scram: true,
    });
  });

  it('atualiza o papel que já existe e pode rodar de novo', async () => {
    const result = await inRollback(admin, async () => {
      await apply(false, 'primeira-senha');
      await admin.query(`ALTER ROLE ${ROLE} BYPASSRLS`);
      await apply(true, 'segunda-senha');
      return check(
        'SELECT rolbypassrls AS v FROM pg_roles WHERE rolname = $1',
        [ROLE],
      );
    });

    // Rodar de novo devolve os atributos certos, mesmo se alguém mudou.
    expect(result).toBe(false);
  });

  it('entra no banco, lê e grava as tabelas novas, sem criar nem esvaziar', async () => {
    const result = await inRollback(admin, async () => {
      await apply(false, 'senha');
      // Uma tabela criada depois, pelo dono, como numa migration futura.
      await admin.query('CREATE TABLE public.int_role_check (id int)');
      return {
        connect: await check('SELECT has_database_privilege($1, $2, $3) AS v', [
          ROLE,
          TEST_DATABASE_NAME,
          'CONNECT',
        ]),
        temp: await check('SELECT has_database_privilege($1, $2, $3) AS v', [
          ROLE,
          TEST_DATABASE_NAME,
          'TEMPORARY',
        ]),
        schemaUsage: await check(
          `SELECT has_schema_privilege($1, 'public', 'USAGE') AS v`,
          [ROLE],
        ),
        schemaCreate: await check(
          `SELECT has_schema_privilege($1, 'public', 'CREATE') AS v`,
          [ROLE],
        ),
        readWrite: await check(
          `SELECT has_table_privilege($1, 'public.int_role_check', 'SELECT, INSERT, UPDATE, DELETE') AS v`,
          [ROLE],
        ),
        truncate: await check(
          `SELECT has_table_privilege($1, 'public.int_role_check', 'TRUNCATE') AS v`,
          [ROLE],
        ),
      };
    });

    expect(result).toEqual({
      connect: true,
      temp: false,
      schemaUsage: true,
      schemaCreate: false,
      readWrite: true,
      truncate: false,
    });
  });

  it('tira a entrada no banco dos outros papéis', async () => {
    const result = await inRollback(admin, async () => {
      await admin.query(`CREATE ROLE ${OTHER} NOLOGIN`);
      // O padrão de um banco novo do Postgres: todo papel entra.
      await admin.query(
        `GRANT CONNECT ON DATABASE ${TEST_DATABASE_NAME} TO PUBLIC`,
      );
      const before = await check(
        'SELECT has_database_privilege($1, $2, $3) AS v',
        [OTHER, TEST_DATABASE_NAME, 'CONNECT'],
      );
      await apply(false, 'senha');
      const after = await check(
        'SELECT has_database_privilege($1, $2, $3) AS v',
        [OTHER, TEST_DATABASE_NAME, 'CONNECT'],
      );
      return { before, after };
    });

    expect(result).toEqual({ before: true, after: false });
  });

  it('o banco de teste fica fechado para os outros papéis', async () => {
    // O preparo do banco de teste tira a entrada de PUBLIC, como o db:role.
    expect(
      await check(
        `SELECT count(*)::int AS v
           FROM pg_database d,
                aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a
          WHERE d.datname = $1 AND a.grantee = 0
            AND a.privilege_type IN ('CONNECT', 'TEMPORARY')`,
        [TEST_DATABASE_NAME],
      ),
    ).toBe(0);
  });

  it('não deixa nada para trás', async () => {
    expect(
      await check(
        'SELECT count(*)::int AS v FROM pg_roles WHERE rolname = ANY($1)',
        [[ROLE, OTHER]],
      ),
    ).toBe(0);
  });
});
