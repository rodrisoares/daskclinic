import { Prisma } from '@prisma/client';
import type { Client } from 'pg';
import {
  INSERT_ONLY_MODELS,
  PERSONAL_BY_CLINIC,
  RLS_CATALOG,
  RLS_KEY_COLUMNS,
  RLS_OWN_RULES,
  type RlsTableType,
} from './rls-catalog';
import {
  DEFAULT_KEY_COLUMN,
  expectedPolicies,
  type RlsPolicy,
  type RlsPolicyCommand,
} from './rls-policies';

/**
 * Conferência do RLS: compara o que o banco tem (`readRlsSnapshot`) com o que
 * o catálogo pede (`catalogTableRules`) e devolve a lista dos problemas, vazia
 * quando está tudo certo. Uma tabela nova sem política, fora do catálogo ou
 * com a política errada aparece aqui, e também os caminhos que passam por
 * cima do RLS: visões, funções SECURITY DEFINER e chaves estrangeiras entre
 * clínicas. O teste `rls-catalog.int-spec.ts` roda a conferência no banco de
 * teste, com todas as migrations.
 */

/** Tabelas do banco que não são da DaskClinic, com o motivo. */
export const IGNORED_TABLES: Readonly<Record<string, string>> = {
  _prisma_migrations: 'o histórico das migrations, do Prisma',
};

/**
 * Funções SECURITY DEFINER aceitas no esquema `public`, pela assinatura
 * (`nome(tipos)`), com o motivo. Elas rodam com os poderes do dono, que passa
 * por cima do RLS, então cada uma precisa de uma razão escrita. As das
 * extensões não contam.
 */
export const ALLOWED_SECURITY_DEFINER: Readonly<Record<string, string>> = {
  'anonymize_audit_log(text)':
    'o papel da API não altera a auditoria. A função só troca os dados pessoais de um paciente da clínica do contexto, e o gatilho confere',
};

/** As permissões que uma tabela só de inclusão não dá ao papel da API. */
export type WritePrivilege = 'UPDATE' | 'DELETE' | 'TRUNCATE';

/** Uma tabela ou visão do esquema `public`, como o banco a descreve. */
export interface RlsRelation {
  name: string;
  kind: 'table' | 'view' | 'materialized-view';
  rls: boolean;
  forced: boolean;
  /** Visão que lê as tabelas com as permissões de quem consulta. */
  securityInvoker: boolean;
  columns: readonly string[];
  /** Tem o gatilho `reject_update_delete()` antes de UPDATE e DELETE. */
  insertOnlyTrigger: boolean;
  /** UPDATE, DELETE e TRUNCATE que o papel da API tem nela. */
  appRoleWrites: readonly WritePrivilege[];
}

/** Uma política do `pg_policies`. */
export interface RlsPolicyRow extends RlsPolicy {
  table: string;
  permissive: boolean;
  roles: readonly string[];
}

/** Uma chave estrangeira, com as colunas na ordem da chave. */
export interface ForeignKeyRow {
  table: string;
  name: string;
  columns: readonly string[];
  refTable: string;
  refColumns: readonly string[];
}

export interface RlsSnapshot {
  relations: readonly RlsRelation[];
  policies: readonly RlsPolicyRow[];
  foreignKeys: readonly ForeignKeyRow[];
  /** As funções SECURITY DEFINER do `public`, menos as das extensões. */
  securityDefinerFunctions: readonly string[];
}

/** O que o catálogo pede, já pelos nomes das tabelas no banco. */
export interface RlsTableRules {
  types: Readonly<Record<string, RlsTableType>>;
  keyColumns: Readonly<Record<string, string>>;
  ownRules: Readonly<Record<string, readonly RlsPolicy[]>>;
  insertOnly: readonly string[];
  /** As do tipo U que podem ter o `clinicId`. */
  personalByClinic: readonly string[];
}

/** Um modelo do Prisma e a tabela dele (`@@map`). */
export interface ModelTable {
  name: string;
  dbName: string | null;
}

/**
 * As regras do catálogo (`rls-catalog.ts`) pelos nomes das tabelas: o modelo
 * com `@@map` vira o nome da tabela no banco.
 */
export function catalogTableRules(
  models: readonly ModelTable[] = Prisma.dmmf.datamodel.models,
  catalog: Readonly<Record<string, RlsTableType>> = RLS_CATALOG,
  keyColumns: Readonly<Record<string, string | undefined>> = RLS_KEY_COLUMNS,
  ownRules: Readonly<
    Record<string, readonly RlsPolicy[] | undefined>
  > = RLS_OWN_RULES,
  insertOnly: readonly string[] = INSERT_ONLY_MODELS,
  personalByClinic: readonly string[] = PERSONAL_BY_CLINIC,
): RlsTableRules {
  const tableOf = (model: string): string =>
    models.find((m) => m.name === model)?.dbName ?? model;
  const byTable = <T>(
    entries: Readonly<Record<string, T | undefined>>,
  ): Record<string, T> =>
    Object.fromEntries(
      Object.entries(entries)
        .filter((entry): entry is [string, T] => entry[1] !== undefined)
        .map(([model, value]) => [tableOf(model), value]),
    );
  return {
    types: byTable(catalog),
    keyColumns: byTable(keyColumns),
    ownRules: byTable(ownRules),
    insertOnly: insertOnly.map(tableOf),
    personalByClinic: personalByClinic.map(tableOf),
  };
}

const normalize = (sql: string | null): string | null =>
  sql === null ? null : sql.replace(/\s+/g, ' ').trim();

const policiesText = (policies: readonly RlsPolicy[]): string =>
  JSON.stringify(
    policies.map((p) => ({
      name: p.name,
      cmd: p.cmd,
      using: normalize(p.using),
      check: normalize(p.check),
    })),
  );

const byName = (a: RlsPolicy, b: RlsPolicy): number =>
  a.name.localeCompare(b.name);

/** Os problemas de uma tabela com RLS (todos os tipos, menos o T). */
function guardedTableProblems(
  table: RlsRelation,
  type: Exclude<RlsTableType, 'T'>,
  policies: readonly RlsPolicyRow[],
  rules: RlsTableRules,
): string[] {
  const problems: string[] = [];
  const name = table.name;
  if (!table.rls) problems.push(`${name}: sem ENABLE ROW LEVEL SECURITY`);
  if (!table.forced) problems.push(`${name}: sem FORCE ROW LEVEL SECURITY`);

  for (const policy of policies) {
    if (!policy.permissive) {
      problems.push(
        `${name}: a política ${policy.name} é RESTRICTIVE, e as do catálogo são PERMISSIVE`,
      );
    }
    if (policy.roles.length !== 1 || policy.roles[0] !== 'public') {
      problems.push(
        `${name}: a política ${policy.name} vale só para ${policy.roles.join(', ')}, e as do catálogo valem para todos os papéis (public)`,
      );
    }
  }

  let expected: readonly RlsPolicy[];
  let label: string;
  const ownRule = rules.ownRules[name];
  if (ownRule) {
    expected = ownRule;
    label = 'da regra própria (RLS_OWN_RULES)';
  } else {
    const keyColumn = rules.keyColumns[name] ?? DEFAULT_KEY_COLUMN[type];
    if (keyColumn !== null && !table.columns.includes(keyColumn)) {
      problems.push(
        `${name}: sem a coluna "${keyColumn}", que a regra do tipo ${type} usa`,
      );
    }
    try {
      expected = expectedPolicies(type, keyColumn);
    } catch (err: unknown) {
      problems.push(`${name}: ${(err as Error).message}`);
      return problems;
    }
    label = `da do tipo ${type}`;
  }

  const found = [...policies].sort(byName);
  const wanted = [...expected].sort(byName);
  if (policiesText(found) !== policiesText(wanted)) {
    problems.push(
      `${name}: política diferente ${label}\n  no banco:  ${policiesText(found)}\n  esperada: ${policiesText(wanted)}`,
    );
  }
  return problems;
}

/**
 * Compara o banco com o catálogo e devolve os problemas, um por linha, na
 * ordem das tabelas. Vazia quando está tudo certo.
 */
export function findRlsProblems(
  snapshot: RlsSnapshot,
  rules: RlsTableRules,
  allowedSecurityDefiner: Readonly<
    Record<string, string>
  > = ALLOWED_SECURITY_DEFINER,
): string[] {
  const problems: string[] = [];
  const existing = new Set(snapshot.relations.map((r) => r.name));
  const insertOnly = new Set(rules.insertOnly);

  for (const relation of snapshot.relations) {
    const name = relation.name;
    if (name in IGNORED_TABLES) continue;

    if (relation.kind === 'view') {
      if (!relation.securityInvoker) {
        problems.push(
          `${name}: visão sem security_invoker. Ela lê as tabelas com as permissões do dono e passa por cima do RLS`,
        );
      }
      continue;
    }
    if (relation.kind === 'materialized-view') {
      problems.push(
        `${name}: visão materializada, que não tem RLS. O papel da API leria todas as clínicas`,
      );
      continue;
    }

    const type = rules.types[name];
    const policies = snapshot.policies.filter((p) => p.table === name);
    if (type === undefined) {
      problems.push(
        `${name}: tabela fora do RLS_CATALOG. Todo modelo entra lá, com o tipo, e a política do tipo vai na migration`,
      );
      continue;
    }

    if (type === 'T') {
      if (relation.rls || relation.forced) {
        problems.push(
          `${name}: tipo T com RLS ligado. Sem GUCs, as consultas do token voltariam vazias`,
        );
      }
      if (policies.length > 0) {
        problems.push(`${name}: tipo T com política, e ele fica sem RLS`);
      }
    } else {
      problems.push(...guardedTableProblems(relation, type, policies, rules));
    }

    // Na PO, o "clinicId" é só uma referência (a auditoria da plataforma, as
    // clínicas em risco, o registro de erros): só a plataforma lê. Na U e na
    // P, ele deixaria dados da clínica com quem não é dela, a não ser que a
    // linha seja mesmo da pessoa (PERSONAL_BY_CLINIC).
    if (
      relation.columns.includes('clinicId') &&
      (type === 'P' || (type === 'U' && !rules.personalByClinic.includes(name)))
    ) {
      problems.push(
        `${name}: tem "clinicId", mas é do tipo ${type}. Tabela com dados de clínica é C, CC ou CP (ou T, se for por token; ou PO, se só a plataforma lê)`,
      );
    }

    if (insertOnly.has(name)) {
      if (!relation.insertOnlyTrigger) {
        problems.push(
          `${name}: só de inclusão, mas sem o gatilho que recusa UPDATE e DELETE (make_insert_only)`,
        );
      }
      if (relation.appRoleWrites.length > 0) {
        problems.push(
          `${name}: só de inclusão, mas o papel da API ainda tem ${relation.appRoleWrites.join(', ')}`,
        );
      }
    } else if (relation.insertOnlyTrigger) {
      problems.push(
        `${name}: tem o gatilho das tabelas só de inclusão, mas está fora do INSERT_ONLY_MODELS`,
      );
    }
  }

  problems.push(...foreignKeyProblems(snapshot, rules));
  for (const fn of snapshot.securityDefinerFunctions) {
    if (!(fn in allowedSecurityDefiner)) {
      problems.push(
        `${fn}: função SECURITY DEFINER. Ela roda com os poderes do dono e passa por cima do RLS. Use SECURITY INVOKER, ou ponha no ALLOWED_SECURITY_DEFINER com o motivo`,
      );
    }
  }

  for (const [table, type] of Object.entries(rules.types)) {
    if (!existing.has(table)) {
      problems.push(
        `${table}: está no RLS_CATALOG (tipo ${type}), mas a tabela não existe no banco. Falta a migration?`,
      );
    }
  }
  const lists: [string, readonly string[]][] = [
    ['RLS_KEY_COLUMNS', Object.keys(rules.keyColumns)],
    ['RLS_OWN_RULES', Object.keys(rules.ownRules)],
    ['INSERT_ONLY_MODELS', rules.insertOnly],
    ['PERSONAL_BY_CLINIC', rules.personalByClinic],
  ];
  for (const [list, tables] of lists) {
    for (const table of tables) {
      const type = rules.types[table];
      if (type === undefined) {
        problems.push(`${table}: está no ${list}, mas fora do RLS_CATALOG`);
      } else if (type === 'T' && list !== 'INSERT_ONLY_MODELS') {
        problems.push(
          `${table}: está no ${list}, mas é do tipo T, que fica sem RLS`,
        );
      }
    }
  }
  for (const [table, column] of Object.entries(rules.keyColumns)) {
    const type = rules.types[table];
    if (type === 'P' || type === 'PO') {
      problems.push(
        `${table}: está no RLS_KEY_COLUMNS ("${column}"), mas o tipo ${type} não tem coluna de dono`,
      );
    }
  }
  return problems;
}

const CLINIC_TYPES: ReadonlySet<RlsTableType> = new Set(['C', 'CC', 'CP']);

/**
 * Chaves estrangeiras entre tabelas da clínica (C, CC e CP) que não levam a
 * clínica junto. O Postgres confere a chave sem o RLS, então uma chave só com
 * o id deixa a clínica A apontar para um registro da B, e o erro de um id
 * inexistente revela que o id existe em outra clínica. A chave certa liga a
 * coluna do dono de uma à da outra: ("clinicId", "patientId") →
 * Patient ("clinicId", "id"). Na `Clinic`, a coluna do dono é o `id`.
 */
function foreignKeyProblems(
  snapshot: RlsSnapshot,
  rules: RlsTableRules,
): string[] {
  const columnsOf = new Map(
    snapshot.relations.map((r) => [r.name, r.columns] as const),
  );
  const keyOf = (table: string): string | null => {
    const type = rules.types[table];
    if (type === undefined || !CLINIC_TYPES.has(type)) return null;
    const key = rules.keyColumns[table] ?? 'clinicId';
    return columnsOf.get(table)?.includes(key) ? key : null;
  };
  const problems: string[] = [];
  for (const fk of snapshot.foreignKeys) {
    const from = keyOf(fk.table);
    const to = keyOf(fk.refTable);
    if (from === null || to === null) continue;
    const linked = fk.columns.some(
      (column, i) => column === from && fk.refColumns[i] === to,
    );
    if (!linked) {
      const cols = (list: readonly string[]) =>
        list.map((c) => `"${c}"`).join(', ');
      problems.push(
        `${fk.table}: a chave estrangeira ${fk.name} (${cols(fk.columns)} → ${fk.refTable} (${cols(fk.refColumns)})) não leva a clínica. Use (${cols([from, ...fk.columns.filter((c) => c !== from)])}) → ${fk.refTable} (${cols([to, ...fk.refColumns.filter((c) => c !== to)])}), senão uma clínica liga registros de outra`,
      );
    }
  }
  return problems;
}

/** Valores que ligam uma opção booleana do Postgres. */
const PG_TRUE = new Set(['true', 'on', 'yes', '1']);

/** A visão tem `security_invoker` ligado nas opções (`reloptions`). */
export function hasSecurityInvoker(options: readonly string[] | null): boolean {
  return (options ?? []).some((option) => {
    const [key, value = ''] = option.split('=');
    return key === 'security_invoker' && PG_TRUE.has(value.toLowerCase());
  });
}

const KINDS: Readonly<Record<string, RlsRelation['kind']>> = {
  r: 'table',
  p: 'table',
  v: 'view',
  m: 'materialized-view',
};

/**
 * Lê do banco as tabelas e visões do esquema `public`, com o RLS, as colunas,
 * o gatilho de só inclusão, as permissões de gravação do papel da API
 * (`appRole`), as políticas, as chaves estrangeiras e as funções SECURITY
 * DEFINER.
 */
export async function readRlsSnapshot(
  client: Pick<Client, 'query'>,
  appRole: string,
): Promise<RlsSnapshot> {
  const relations = await client.query<{
    name: string;
    relkind: string;
    rls: boolean;
    forced: boolean;
    options: string[] | null;
    columns: string[];
    insertOnlyTrigger: boolean;
    appRoleWrites: WritePrivilege[];
  }>(
    // Gatilho de só inclusão: o reject_update_delete(), BEFORE (2) e FOR
    // EACH ROW (1), em UPDATE (16) e DELETE (8), e ligado.
    `SELECT c.relname::text AS name,
            c.relkind::text AS relkind,
            c.relrowsecurity AS rls,
            c.relforcerowsecurity AS forced,
            c.reloptions::text[] AS options,
            ARRAY(
              SELECT a.attname::text FROM pg_attribute a
               WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
               ORDER BY a.attnum
            ) AS columns,
            EXISTS (
              SELECT 1 FROM pg_trigger t
                JOIN pg_proc p ON p.oid = t.tgfoid
                JOIN pg_namespace pn ON pn.oid = p.pronamespace
               WHERE t.tgrelid = c.oid AND NOT t.tgisinternal
                 AND t.tgenabled <> 'D'
                 AND pn.nspname = 'public' AND p.proname = 'reject_update_delete'
                 AND t.tgtype & 27 = 27
            ) AS "insertOnlyTrigger",
            ARRAY(
              SELECT w FROM unnest(ARRAY['UPDATE', 'DELETE', 'TRUNCATE']) AS w
               WHERE c.relkind IN ('r', 'p')
                 AND CASE w WHEN 'UPDATE' THEN has_any_column_privilege($1, c.oid, w)
                            ELSE has_table_privilege($1, c.oid, w) END
            ) AS "appRoleWrites"
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm')
      ORDER BY c.relname COLLATE "C"`,
    [appRole],
  );
  const policies = await client.query<{
    table: string;
    name: string;
    cmd: RlsPolicyCommand;
    permissive: string;
    roles: string[];
    using: string | null;
    check: string | null;
  }>(
    `SELECT tablename::text AS "table",
            policyname::text AS name,
            cmd::text AS cmd,
            permissive::text AS permissive,
            roles::text[] AS roles,
            qual AS "using",
            with_check AS "check"
       FROM pg_policies
      WHERE schemaname = 'public'
      ORDER BY tablename COLLATE "C", policyname COLLATE "C"`,
  );
  const foreignKeys = await client.query<ForeignKeyRow>(
    // As colunas na ordem da chave. As cópias da chave nas partições
    // (conparentid) ficam de fora.
    `SELECT src.relname::text AS "table",
            con.conname::text AS name,
            ARRAY(
              SELECT a.attname::text
                FROM unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord)
                JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.attnum
               ORDER BY k.ord
            ) AS columns,
            ref.relname::text AS "refTable",
            ARRAY(
              SELECT a.attname::text
                FROM unnest(con.confkey) WITH ORDINALITY AS k(attnum, ord)
                JOIN pg_attribute a ON a.attrelid = con.confrelid AND a.attnum = k.attnum
               ORDER BY k.ord
            ) AS "refColumns"
       FROM pg_constraint con
       JOIN pg_class src ON src.oid = con.conrelid
       JOIN pg_namespace n ON n.oid = src.relnamespace
       JOIN pg_class ref ON ref.oid = con.confrelid
      WHERE con.contype = 'f' AND con.conparentid = 0 AND n.nspname = 'public'
      ORDER BY src.relname COLLATE "C", con.conname COLLATE "C"`,
  );
  const definers = await client.query<{ signature: string }>(
    `SELECT p.oid::regprocedure::text AS signature
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.prosecdef
        AND NOT EXISTS (
          SELECT 1 FROM pg_depend d
           WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid
             AND d.deptype = 'e'
        )
      ORDER BY p.oid::regprocedure::text COLLATE "C"`,
  );
  return {
    foreignKeys: foreignKeys.rows,
    securityDefinerFunctions: definers.rows.map((r) => r.signature),
    relations: relations.rows.map(({ relkind, options, ...row }) => ({
      ...row,
      kind: KINDS[relkind],
      securityInvoker: hasSecurityInvoker(options),
    })),
    policies: policies.rows.map((row) => ({
      ...row,
      permissive: row.permissive === 'PERMISSIVE',
    })),
  };
}
