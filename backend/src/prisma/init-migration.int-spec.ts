import type { Client } from 'pg';
import { TEST_APP_ROLE } from '../test/integration/test-database';
import {
  connectTestClient,
  inRollback,
  sqlState,
} from '../test/integration/test-pg';

/**
 * Extensões e funções de apoio da migration inicial, conferidas no banco de
 * teste. As do RLS são lidas pelo papel dos testes, que tem as mesmas
 * permissões do papel da API.
 */
describe('migration inicial', () => {
  let admin: Client;
  let app: Client;

  beforeAll(async () => {
    admin = await connectTestClient();
    app = await connectTestClient({ role: TEST_APP_ROLE });
  });

  afterAll(async () => {
    await admin.end();
    await app.end();
  });

  /** Valor de uma expressão SQL, numa transação com os GUCs dados. */
  async function valueWith(
    client: Client,
    gucs: Record<string, string>,
    expression: string,
  ): Promise<unknown> {
    return inRollback(client, async () => {
      for (const [name, value] of Object.entries(gucs)) {
        await client.query('SELECT set_config($1, $2, true)', [name, value]);
      }
      const { rows } = await client.query<{ v: unknown }>(
        `SELECT ${expression} AS v`,
      );
      return rows[0].v;
    });
  }

  it('instala as extensões unaccent e pg_trgm', async () => {
    const { rows } = await admin.query<{ extname: string }>(
      `SELECT extname FROM pg_extension
        WHERE extname IN ('unaccent', 'pg_trgm') ORDER BY extname`,
    );

    expect(rows.map((r) => r.extname)).toEqual(['pg_trgm', 'unaccent']);
  });

  describe('funções dos GUCs do RLS', () => {
    it('sem contexto, não liberam nada', async () => {
      const { rows } = await app.query(
        `SELECT app_user_id() AS u, app_clinic_id() AS c,
                app_platform_role() AS p, app_support_access() AS s`,
      );

      expect(rows[0]).toEqual({ u: null, c: null, p: null, s: false });
    });

    it('leem o usuário e a clínica gravados na transação', async () => {
      const gucs = { 'app.user_id': 'u-1', 'app.clinic_id': 'c-1' };

      expect(await valueWith(app, gucs, 'app_user_id()')).toBe('u-1');
      expect(await valueWith(app, gucs, 'app_clinic_id()')).toBe('c-1');
    });

    it('tratam o valor vazio como ausente', async () => {
      const gucs = {
        'app.user_id': '',
        'app.clinic_id': '',
        'app.platform_role': '',
        'app.support_access': '',
      };

      expect(
        await valueWith(
          app,
          gucs,
          'row(app_user_id(), app_clinic_id(), app_platform_role(), app_support_access())::text',
        ),
      ).toBe('(,,,f)');
    });

    it('não deixam o valor passar para a transação seguinte', async () => {
      await valueWith(app, { 'app.clinic_id': 'c-1' }, '1');

      const { rows } = await app.query<{ c: string | null }>(
        'SELECT app_clinic_id() AS c',
      );

      expect(rows[0].c).toBeNull();
    });

    it.each(['SUPER_ADMIN', 'ATTENDANT', 'SYSTEM'])(
      'aceitam o papel da plataforma %s',
      async (role) => {
        expect(
          await valueWith(
            app,
            { 'app.platform_role': role },
            'app_platform_role()',
          ),
        ).toBe(role);
      },
    );

    it.each(['ADMIN', 'super_admin', 'SUPER_ADMIN ', 'qualquer'])(
      'ignoram o papel desconhecido "%s"',
      async (role) => {
        expect(
          await valueWith(
            app,
            { 'app.platform_role': role },
            'app_platform_role()',
          ),
        ).toBeNull();
      },
    );

    it('ligam o acesso de suporte só com o texto true', async () => {
      for (const [value, expected] of [
        ['true', true],
        ['TRUE', false],
        ['1', false],
        ['yes', false],
        ['false', false],
      ] as const) {
        expect(
          await valueWith(
            app,
            { 'app.support_access': value },
            'app_support_access()',
          ),
        ).toBe(expected);
      }
    });
  });

  describe('busca sem acento', () => {
    it.each([
      ['  JOSÉ  da   Conceição ', 'jose da conceicao'],
      ['Ângela Müller', 'angela muller'],
      ['ÇÃÕ àéîõü', 'cao aeiou'],
      ['Limpeza de pele\tprofunda', 'limpeza de pele profunda'],
      ['', ''],
    ])('normaliza "%s"', async (input, expected) => {
      const { rows } = await app.query<{ v: string }>(
        'SELECT normalize_for_search($1) AS v',
        [input],
      );

      expect(rows[0].v).toBe(expected);
    });

    it('devolve NULL para NULL', async () => {
      const { rows } = await app.query<{ v: string | null }>(
        'SELECT normalize_for_search(NULL) AS v',
      );

      expect(rows[0].v).toBeNull();
    });

    it('serve num índice de trigramas e acha por parte do nome', async () => {
      const found = await inRollback(admin, async () => {
        await admin.query('CREATE TEMP TABLE busca (nome text)');
        await admin.query(
          'CREATE INDEX ON busca USING gin (normalize_for_search(nome) gin_trgm_ops)',
        );
        await admin.query(
          `INSERT INTO busca VALUES ('Maria da Conceição'), ('João Silva'), ('Conceição Antunes')`,
        );
        const { rows } = await admin.query<{ nome: string }>(
          `SELECT nome FROM busca
            WHERE normalize_for_search(nome) LIKE '%' || normalize_for_search($1) || '%'
            ORDER BY nome`,
          ['CONCEICAO'],
        );
        return rows.map((r) => r.nome);
      });

      expect(found).toEqual(['Conceição Antunes', 'Maria da Conceição']);
    });

    it('são IMMUTABLE, como o índice exige', async () => {
      const { rows } = await admin.query<{ proname: string; v: string }>(
        `SELECT proname, provolatile AS v FROM pg_proc
          WHERE proname IN ('immutable_unaccent', 'normalize_for_search')
          ORDER BY proname`,
      );

      expect(rows).toEqual([
        { proname: 'immutable_unaccent', v: 'i' },
        { proname: 'normalize_for_search', v: 'i' },
      ]);
    });
  });

  describe('gatilho das tabelas só de inclusão', () => {
    async function withInsertOnlyTable<T>(fn: () => Promise<T>): Promise<T> {
      return inRollback(admin, async () => {
        await admin.query('CREATE TEMP TABLE registro (id int, texto text)');
        await admin.query(
          `CREATE TRIGGER registro_insert_only BEFORE UPDATE OR DELETE ON registro
             FOR EACH ROW EXECUTE FUNCTION reject_update_delete()`,
        );
        await admin.query(`INSERT INTO registro VALUES (1, 'primeiro')`);
        return fn();
      });
    }

    /** Roda o comando num savepoint e devolve o erro (ou null). */
    async function failureOf(sql: string): Promise<unknown> {
      await admin.query('SAVEPOINT tentativa');
      try {
        await admin.query(sql);
        await admin.query('RELEASE SAVEPOINT tentativa');
        return null;
      } catch (err: unknown) {
        await admin.query('ROLLBACK TO SAVEPOINT tentativa');
        return err;
      }
    }

    it('aceita a inclusão', async () => {
      const count = await withInsertOnlyTable(async () => {
        await admin.query(`INSERT INTO registro VALUES (2, 'segundo')`);
        const { rows } = await admin.query<{ n: string }>(
          'SELECT count(*) AS n FROM registro',
        );
        return rows[0].n;
      });

      expect(count).toBe('2');
    });

    it('recusa UPDATE e DELETE, até para o superusuário', async () => {
      const [update, remove] = await withInsertOnlyTable(async () => [
        await failureOf(`UPDATE registro SET texto = 'mudou'`),
        await failureOf('DELETE FROM registro'),
      ]);

      expect(sqlState(update)).toBe('42501');
      expect((update as Error).message).toBe(
        'A tabela "registro" só aceita inclusão: UPDATE recusado.',
      );
      expect(sqlState(remove)).toBe('42501');
      expect((remove as Error).message).toContain('DELETE recusado');
    });
  });

  describe('papel da API', () => {
    it('não cria tabelas', async () => {
      let error: unknown = null;
      try {
        await inRollback(app, () =>
          app.query('CREATE TABLE public.tentativa (id int)'),
        );
      } catch (err: unknown) {
        error = err;
      }

      expect(sqlState(error)).toBe('42501');
    });

    it('não é superusuário nem tem BYPASSRLS', async () => {
      const { rows } = await app.query(
        `SELECT current_user AS name, rolsuper, rolbypassrls
           FROM pg_roles WHERE rolname = current_user`,
      );

      expect(rows[0]).toEqual({
        name: TEST_APP_ROLE,
        rolsuper: false,
        rolbypassrls: false,
      });
    });
  });
});
