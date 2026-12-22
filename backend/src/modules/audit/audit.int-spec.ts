import type { Client } from 'pg';
import { TEST_APP_ROLE } from '../../test/integration/test-database';
import {
  connectTestClient,
  inRollback,
  sqlState,
} from '../../test/integration/test-pg';

const id = (n: number) => `0000000${n}-bbbb-4000-8000-000000000000`;
const [MODELO, OUTRA, PATIENT, OTHER_PATIENT, USER] = [1, 2, 3, 4, 5].map(id);

/** A trava da auditoria no Postgres. Tudo numa transação que volta atrás. */
describe('auditoria no banco', () => {
  let db: Client;
  beforeAll(async () => {
    db = await connectTestClient();
  });
  afterAll(() => db.end());

  const add = (n: number, clinicId: string, patientId: string | null) =>
    db.query(
      `INSERT INTO "AuditLog" (id, "clinicId", "actorKind", action, category, "patientId", changes, "personalChanges")
       VALUES ($1, $2, 'SYSTEM', 'patient.updated', 'patients', $3, '[{"field":"tag"}]', $4)`,
      [id(n), clinicId, patientId, patientId && '[{"field":"cpf"}]'],
    );
  const asApi = async (clinicId: string) => {
    await db.query(`SET LOCAL ROLE ${TEST_APP_ROLE}`);
    await db.query(`SELECT set_config('app.clinic_id', $1, true)`, [clinicId]);
  };
  /** O código do erro, ou o número de linhas. */
  const attempt = async (sql: string, params: unknown[] = []) => {
    await db.query('SAVEPOINT attempt');
    try {
      return (await db.query(sql, params)).rowCount;
    } catch (err: unknown) {
      await db.query('ROLLBACK TO SAVEPOINT attempt');
      return sqlState(err);
    }
  };
  const scene = (run: () => Promise<void>) =>
    inRollback(db, async () => {
      for (const [clinicId, slug] of [
        [MODELO, 'audit-modelo'],
        [OUTRA, 'audit-outra'],
      ]) {
        await db.query(
          `INSERT INTO "Clinic" (id, name, slug, "updatedAt") VALUES ($1, $2::text, $2::text, now())`,
          [clinicId, slug],
        );
      }
      await add(1, MODELO, PATIENT);
      await add(2, MODELO, OTHER_PATIENT);
      await add(3, MODELO, null);
      await add(4, OUTRA, PATIENT);
      await db.query(
        `INSERT INTO "PlatformAuditLog" (id, action, category) VALUES ($1, 'x', 'x')`,
        [id(9)],
      );
      await run();
    });

  it.each(['AuditLog', 'PlatformAuditLog'])(
    '%s: nem o superusuário altera ou apaga',
    async (table) => {
      await scene(async () => {
        expect(await attempt(`UPDATE "${table}" SET action = 'y'`)).toBe(
          '42501',
        );
        expect(await attempt(`DELETE FROM "${table}"`)).toBe('42501');
      });
    },
  );

  it('o papel da API inclui e lê só na sua clínica, e não altera', async () => {
    await scene(async () => {
      await asApi(MODELO);
      expect(await attempt('SELECT id FROM "AuditLog"')).toBe(3);
      expect(await attempt('SELECT id FROM "PlatformAuditLog"')).toBe(0);
      const insert = `INSERT INTO "AuditLog" (id, "clinicId", "actorKind", action, category) VALUES ($1, $2, 'SYSTEM', 'x', 'x')`;
      expect(await attempt(insert, [id(5), MODELO])).toBe(1);
      expect(await attempt(insert, [id(6), OUTRA])).toBe('42501');
      for (const sql of [
        `UPDATE "AuditLog" SET "personalChanges" = '"[anonimizado]"'`,
        'DELETE FROM "AuditLog"',
        'TRUNCATE "AuditLog"',
      ]) {
        expect(await attempt(sql)).toBe('42501');
      }
    });
  });

  it('anonimizar troca só os dados daquele paciente, naquela clínica', async () => {
    await scene(async () => {
      const read = async () =>
        (
          await db.query<{ row: Record<string, unknown> }>(
            `SELECT to_jsonb(a) AS row FROM "AuditLog" a ORDER BY id`,
          )
        ).rows.map(({ row }) => row);
      const before = await read();
      const run = async () =>
        (
          await db.query<{ n: number }>('SELECT anonymize_audit_log($1) AS n', [
            PATIENT,
          ])
        ).rows[0].n;
      await asApi(MODELO);
      expect(await run()).toBe(1);
      expect(await run()).toBe(0);
      await db.query('RESET ROLE');

      expect(await read()).toEqual([
        { ...before[0], personalChanges: '[anonimizado]' },
        ...before.slice(1),
      ]);
    });
  });

  it('sem clínica no contexto, anonimizar não muda nada', async () => {
    await scene(async () => {
      await asApi('');
      const { rows } = await db.query('SELECT anonymize_audit_log($1) AS n', [
        PATIENT,
      ]);
      expect(rows).toEqual([{ n: 0 }]);
    });
  });

  it('o gatilho recusa a anonimização que mexe em mais alguma coisa', async () => {
    await scene(async () => {
      const mark = `"personalChanges" = '"[anonimizado]"'`;
      for (const sql of [
        `UPDATE "AuditLog" SET ${mark}, action = 'y' WHERE id = '${id(1)}'`,
        `UPDATE "AuditLog" SET "personalChanges" = '[]' WHERE id = '${id(1)}'`,
        `UPDATE "AuditLog" SET "personalChanges" = NULL WHERE id = '${id(1)}'`,
        `UPDATE "AuditLog" SET ${mark}, "patientId" = '${USER}' WHERE id = '${id(3)}'`,
      ]) {
        expect(await attempt(sql)).toBe('42501');
      }
    });
  });

  it('recusa ação de pessoa sem a pessoa, e dado pessoal sem o paciente', async () => {
    await scene(async () => {
      const insert = (kind: string, personal: string | null) =>
        attempt(
          `INSERT INTO "AuditLog" (id, "clinicId", "actorKind", action, category, "personalChanges") VALUES ($1, $2, $3::"AuditActorKind", 'x', 'x', $4)`,
          [id(7), MODELO, kind, personal],
        );
      expect(await insert('USER', null)).toBe('23514');
      expect(await insert('SYSTEM', '[]')).toBe('23514');
    });
  });
});
