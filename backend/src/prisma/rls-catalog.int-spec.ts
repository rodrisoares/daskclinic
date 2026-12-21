import type { Client } from 'pg';
import { TEST_APP_ROLE } from '../test/integration/test-database';
import {
  connectTestClient,
  inRollback,
  sqlState,
} from '../test/integration/test-pg';
import {
  catalogTableRules,
  findRlsProblems,
  readRlsSnapshot,
  type RlsTableRules,
} from './rls-check';

/**
 * O catálogo do RLS conferido no banco de teste, com todas as migrations:
 * toda tabela está no `RLS_CATALOG`, com RLS ligado e forçado e a política
 * exata do tipo. Uma tabela nova sem política, fora do catálogo ou com a
 * política errada quebra o primeiro teste. Os outros provam, com tabelas
 * provisórias, que a conferência acha cada um desses erros no banco de
 * verdade.
 */
describe('catálogo do RLS no banco', () => {
  let admin: Client;

  beforeAll(async () => {
    admin = await connectTestClient();
  });

  afterAll(async () => {
    await admin.end();
  });

  const check = async (rules: RlsTableRules): Promise<string[]> =>
    findRlsProblems(await readRlsSnapshot(admin, TEST_APP_ROLE), rules);

  it('toda tabela do banco está no catálogo, com a política do tipo', async () => {
    // Problema aqui: a mensagem diz a tabela e o que falta. Veja a seção RLS
    // da doc do banco: o modelo entra no RLS_CATALOG e a migration chama o
    // enable_rls() com o tipo.
    expect(await check(catalogTableRules())).toEqual([]);
  });

  it('acha cada erro de uma tabela nova, e aceita as tabelas certas', async () => {
    const problems = await inRollback(admin, async () => {
      const ddl = [
        // Certas.
        `CREATE TABLE fx_ok (id text, "clinicId" text)`,
        `SELECT enable_rls('fx_ok', 'C')`,
        `CREATE TABLE "Fx Clinic" (id text PRIMARY KEY, name text)`,
        `SELECT enable_rls('"Fx Clinic"', 'CP', 'id')`,
        `CREATE TABLE fx_token (id text, "clinicId" text, "tokenHash" text)`,
        `CREATE TABLE fx_audit_ok (id text, "clinicId" text)`,
        `SELECT enable_rls('fx_audit_ok', 'C')`,
        `SELECT make_insert_only('fx_audit_ok')`,
        `CREATE VIEW fx_view_ok WITH (security_invoker = true) AS SELECT id FROM fx_ok`,
        `CREATE TABLE fx_parent (id text PRIMARY KEY, "clinicId" text NOT NULL REFERENCES "Fx Clinic" (id), UNIQUE ("clinicId", id))`,
        `SELECT enable_rls('fx_parent', 'C')`,
        `CREATE TABLE fx_child_ok (id text, "clinicId" text, "parentId" text, FOREIGN KEY ("clinicId", "parentId") REFERENCES fx_parent ("clinicId", id))`,
        `SELECT enable_rls('fx_child_ok', 'C')`,
        `CREATE TABLE fx_platform_ref (id text, "clinicId" text)`,
        `SELECT enable_rls('fx_platform_ref', 'PO')`,
        // Erradas.
        `CREATE TABLE fx_outside (id text)`,
        `CREATE TABLE fx_no_policy (id text, "clinicId" text)`,
        `ALTER TABLE fx_no_policy ENABLE ROW LEVEL SECURITY`,
        `ALTER TABLE fx_no_policy FORCE ROW LEVEL SECURITY`,
        `CREATE TABLE fx_no_force (id text, "clinicId" text)`,
        `SELECT enable_rls('fx_no_force', 'C')`,
        `ALTER TABLE fx_no_force NO FORCE ROW LEVEL SECURITY`,
        `CREATE TABLE fx_wrong_type (id text, "clinicId" text)`,
        `SELECT enable_rls('fx_wrong_type', 'C')`,
        `CREATE TABLE fx_token_rls (id text)`,
        `SELECT enable_rls('fx_token_rls', 'PO')`,
        `CREATE TABLE fx_account (id text, "userId" text, "clinicId" text)`,
        `SELECT enable_rls('fx_account', 'U')`,
        `CREATE TABLE fx_audit (id text, "clinicId" text)`,
        `SELECT enable_rls('fx_audit', 'C')`,
        `CREATE VIEW fx_view AS SELECT id FROM fx_ok`,
        `CREATE MATERIALIZED VIEW fx_totals AS SELECT count(*) FROM fx_ok`,
        `CREATE TABLE fx_child (id text, "clinicId" text, "parentId" text REFERENCES fx_parent (id))`,
        `SELECT enable_rls('fx_child', 'C')`,
        `CREATE FUNCTION fx_leak() RETURNS bigint LANGUAGE sql SECURITY DEFINER AS $$ SELECT count(*) FROM public.fx_ok $$`,
      ];
      for (const sql of ddl) await admin.query(sql);

      const real = catalogTableRules();
      return check({
        ...real,
        types: {
          ...real.types,
          fx_ok: 'C',
          'Fx Clinic': 'CP',
          fx_token: 'T',
          fx_audit_ok: 'C',
          fx_no_policy: 'C',
          fx_no_force: 'C',
          fx_wrong_type: 'CC',
          fx_token_rls: 'T',
          fx_account: 'U',
          fx_audit: 'C',
          fx_parent: 'C',
          fx_child_ok: 'C',
          fx_child: 'C',
          fx_platform_ref: 'PO',
        },
        keyColumns: { ...real.keyColumns, 'Fx Clinic': 'id' },
        insertOnly: [...real.insertOnly, 'fx_audit_ok', 'fx_audit'],
      });
    });

    expect(problems.map((p) => p.split('\n')[0])).toEqual([
      'fx_account: tem "clinicId", mas é do tipo U. Tabela com dados de clínica é C, CC ou CP (ou T, se for por token; ou PO, se só a plataforma lê)',
      'fx_audit: só de inclusão, mas sem o gatilho que recusa UPDATE e DELETE (make_insert_only)',
      'fx_audit: só de inclusão, mas o papel da API ainda tem UPDATE, DELETE',
      'fx_no_force: sem FORCE ROW LEVEL SECURITY',
      'fx_no_policy: política diferente da do tipo C',
      'fx_outside: tabela fora do RLS_CATALOG. Todo modelo entra lá, com o tipo, e a política do tipo vai na migration',
      'fx_token_rls: tipo T com RLS ligado. Sem GUCs, as consultas do token voltariam vazias',
      'fx_token_rls: tipo T com política, e ele fica sem RLS',
      'fx_totals: visão materializada, que não tem RLS. O papel da API leria todas as clínicas',
      'fx_view: visão sem security_invoker. Ela lê as tabelas com as permissões do dono e passa por cima do RLS',
      'fx_wrong_type: política diferente da do tipo CC',
      'fx_child: a chave estrangeira fx_child_parentId_fkey ("parentId" → fx_parent ("id")) não leva a clínica. Use ("clinicId", "parentId") → fx_parent ("clinicId", "id"), senão uma clínica liga registros de outra',
      'fx_leak(): função SECURITY DEFINER. Ela roda com os poderes do dono e passa por cima do RLS. Use SECURITY INVOKER, ou ponha no ALLOWED_SECURITY_DEFINER com o motivo',
    ]);
  });

  it('a chave com a clínica junto recusa a ligação com outra clínica, com o mesmo erro do id que não existe', async () => {
    const CLINIC_A = '11111111-1111-4111-8111-111111111111';
    const CLINIC_B = '22222222-2222-4222-8222-222222222222';
    const result = await inRollback(admin, async () => {
      await admin.query(
        `CREATE TABLE fx_patient (id text PRIMARY KEY, "clinicId" text NOT NULL, UNIQUE ("clinicId", id))`,
      );
      await admin.query(
        `CREATE TABLE fx_appointment (id text PRIMARY KEY, "clinicId" text NOT NULL, "patientId" text NOT NULL,
           FOREIGN KEY ("clinicId", "patientId") REFERENCES fx_patient ("clinicId", id))`,
      );
      await admin.query(`SELECT enable_rls('fx_patient', 'C')`);
      await admin.query(`SELECT enable_rls('fx_appointment', 'C')`);
      await admin.query(
        `INSERT INTO fx_patient VALUES ('pa', $1), ('pb', $2)`,
        [CLINIC_A, CLINIC_B],
      );
      await admin.query(`SET LOCAL ROLE ${TEST_APP_ROLE}`);
      await admin.query(`SELECT set_config('app.clinic_id', $1, true)`, [
        CLINIC_A,
      ]);
      const codes: Record<string, string> = {};
      for (const [name, patientId] of [
        ['da própria clínica', 'pa'],
        ['de outra clínica', 'pb'],
        ['que não existe', 'px'],
      ]) {
        await admin.query('SAVEPOINT tentativa');
        try {
          await admin.query(`INSERT INTO fx_appointment VALUES ($1, $2, $3)`, [
            `ag-${patientId}`,
            CLINIC_A,
            patientId,
          ]);
          codes[name] = 'aceito';
        } catch (err: unknown) {
          codes[name] = sqlState(err) ?? '?';
        }
        await admin.query('ROLLBACK TO SAVEPOINT tentativa');
      }
      await admin.query('RESET ROLE');
      return codes;
    });

    expect(result).toEqual({
      'da própria clínica': 'aceito',
      'de outra clínica': '23503',
      'que não existe': '23503',
    });
  });

  it('acha a política mudada à mão depois do enable_rls()', async () => {
    const problems = await inRollback(admin, async () => {
      await admin.query(`CREATE TABLE fx_changed (id text, "clinicId" text)`);
      await admin.query(`SELECT enable_rls('fx_changed', 'C')`);
      await admin.query(
        `ALTER POLICY rls_all ON fx_changed USING ("clinicId" = app_clinic_id() OR app_platform_role() IS NOT NULL)`,
      );
      const real = catalogTableRules();
      return check({ ...real, types: { ...real.types, fx_changed: 'C' } });
    });

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(
      'fx_changed: política diferente da do tipo C',
    );
    expect(problems[0]).toContain('app_platform_role() IS NOT NULL');
  });
});
