import { Prisma } from '@prisma/client';
import { adultBornUntil, monthOf } from './patient-dates';
import {
  MAX_SUGGESTIONS,
  ORIGINS_BY_LABEL,
  PAGE_SIZE,
} from './patient-options';
import type { ListPatientsDto, Sort, SuggestPatientsDto } from './patients.dto';

/*
 * As consultas da lista, que filtram e ordenam no banco. O que a pessoa digita
 * vai sempre como parâmetro.
 */

type Tx = Prisma.TransactionClient;
const { sql } = Prisma;

export type DuplicateReason = 'PHONE' | 'NAME_AND_BIRTH';

/** Onde e em que dia. `p` é sempre o paciente. */
export interface Scope {
  clinicId: string;
  today: string;
}

const isMinor = (today: string, patient = sql`p`) =>
  sql`${patient}."birthDate" > ${adultBornUntil(today)}::date`;

/** O responsável que vale agora: o de um menor, sem ter sido encerrado. */
const currentGuardian = (today: string, columns: Prisma.Sql) => sql`
  SELECT ${columns} FROM "PatientGuardian" g
   WHERE g."clinicId" = p."clinicId" AND g."patientId" = p."id"
     AND g."endedAt" IS NULL AND ${isMinor(today)}`;

const contactPhone = (today: string) =>
  sql`COALESCE(p."phone", (${currentGuardian(today, sql`g."phone"`)}))`;

const lacksGuardian = (today: string) => sql`
  (p."birthDate" IS NOT NULL AND ${isMinor(today)}
   AND NOT EXISTS (${currentGuardian(today, sql`1`)}))`;

const isIncomplete = (today: string) => sql`
  (p."cpf" IS NULL OR p."birthDate" IS NULL OR ${lacksGuardian(today)})`;

/** Os aniversariantes do mês: só ativos que aceitam promoções. */
const hasBirthday = (today: string) => sql`
  (p."isActive" AND NOT p."noPromotions"
   AND EXTRACT(MONTH FROM p."birthDate") = ${monthOf(today)}::int)`;

/**
 * Só números, com 3 ou mais, procuram no CPF e no celular. O resto procura no
 * nome. O `strpos` não tem curingas: o `%` e o `_` são texto comum.
 */
export const digitsOf = (search: string): string | null =>
  /^[\d\s().+/-]+$/.test(search) ? search.replace(/\D/g, '') : null;

const MIN_DIGITS = 3;
const MIN_LETTERS = 2;

function matches(search: string, today: string): Prisma.Sql {
  const digits = digitsOf(search);
  if (digits === null || digits.length < MIN_DIGITS) {
    return sql`strpos(p."searchName", (SELECT public.normalize_for_search(${search}))) > 0`;
  }
  return sql`
    (strpos(p."cpf", ${digits}) > 0 OR strpos(p."phone", ${digits}) > 0
     OR strpos((${currentGuardian(today, sql`g."phone"`)}), ${digits}) > 0)`;
}

function filtersOf(
  { clinicId, today }: Scope,
  list: ListPatientsDto,
): Prisma.Sql {
  const { search, situation, origin, tagId } = list;
  const parts = [sql`p."clinicId" = ${clinicId}`];
  if (situation !== 'ALL') {
    parts.push(sql`p."isActive" = ${situation === 'ACTIVE'}`);
  }
  if (list.incomplete) parts.push(isIncomplete(today));
  if (list.birthdays) parts.push(hasBirthday(today));
  if (list.noPromotions) parts.push(sql`p."noPromotions"`);
  if (origin) parts.push(sql`p."origin" = ${origin}::"PatientOrigin"`);
  if (tagId) {
    parts.push(sql`EXISTS (
      SELECT 1 FROM "PatientTagAssignment" a
       WHERE a."clinicId" = p."clinicId" AND a."patientId" = p."id"
         AND a."tagId" = ${tagId})`);
  }
  if (search) parts.push(matches(search, today));
  return Prisma.join(parts, ' AND ');
}

/** O que cada coluna compara. Um vazio fica sempre no fim. */
const SORT_KEYS: Record<Sort, (today: string) => Prisma.Sql> = {
  name: () => sql`p."searchName"`,
  phone: (today) => sql`${contactPhone(today)} COLLATE "C"`,
  cpf: () => sql`p."cpf" COLLATE "C"`,
  // Do mais novo para o mais velho: a idade cresce quando a data diminui.
  age: () => sql`CURRENT_DATE - p."birthDate"`,
  origin: () =>
    sql`array_position(${[...ORIGINS_BY_LABEL]}::text[], p."origin"::text)`,
  tags: () => sql`t."names" COLLATE "C"`,
  createdAt: () => sql`p."createdAt"`,
  // Primeiro quantos faltam, e depois os rótulos.
  missing: (today) => sql`
    NULLIF(num_nulls(p."cpf", p."birthDate")
           + (${lacksGuardian(today)})::int, 0)::text
    || concat_ws(', ', CASE WHEN p."cpf" IS NULL THEN 'CPF' END,
         CASE WHEN p."birthDate" IS NULL THEN 'data de nascimento' END,
         CASE WHEN ${lacksGuardian(today)} THEN 'responsável' END) COLLATE "C"`,
};

/** Os nomes das etiquetas de cada paciente, em ordem, numa linha. */
const tagNames = (clinicId: string) => sql`
  LEFT JOIN (
    SELECT a."patientId",
           string_agg(k."key", ', ' ORDER BY k."key" COLLATE "C") AS "names"
      FROM "PatientTagAssignment" a
      JOIN (SELECT "id", public.normalize_for_search("name") AS "key"
              FROM "PatientTag" WHERE "clinicId" = ${clinicId} OFFSET 0) k
        ON k."id" = a."tagId"
     WHERE a."clinicId" = ${clinicId}
     GROUP BY a."patientId"
  ) t ON t."patientId" = p."id"`;

export interface PatientPage {
  page: number;
  total: number;
  /** Os desta página, em ordem. */
  ids: string[];
}

/** Uma página da lista. Além da última, devolve a última. */
export async function findPage(
  tx: Tx,
  scope: Scope,
  list: ListPatientsDto,
): Promise<PatientPage> {
  const where = filtersOf(scope, list);
  const [counted] = await tx.$queryRaw<{ total: number }[]>`
    SELECT count(*)::int AS total FROM "Patient" p WHERE ${where}`;
  const total = counted?.total ?? 0;
  const page = Math.min(list.page, Math.max(1, Math.ceil(total / PAGE_SIZE)));
  const direction = list.direction === 'asc' ? sql`ASC` : sql`DESC`;
  const order =
    list.sort === 'name'
      ? sql`p."searchName" ${direction}`
      : sql`${SORT_KEYS[list.sort](scope.today)} ${direction} NULLS LAST, p."searchName"`;
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT p."id" FROM "Patient" p
    ${list.sort === 'tags' ? tagNames(scope.clinicId) : Prisma.empty}
     WHERE ${where}
     ORDER BY ${order}, p."id"
     LIMIT ${PAGE_SIZE}::int OFFSET ${(page - 1) * PAGE_SIZE}::int`;
  return { page, total, ids: rows.map(({ id }) => id) };
}

export interface PatientCounts {
  active: number;
  inactive: number;
  /** Só os ativos. */
  incomplete: number;
  birthdays: number;
}

export async function countPatients(
  tx: Tx,
  { clinicId, today }: Scope,
): Promise<PatientCounts> {
  const [counts] = await tx.$queryRaw<PatientCounts[]>`
    SELECT count(*) FILTER (WHERE p."isActive")::int AS active,
           count(*) FILTER (WHERE NOT p."isActive")::int AS inactive,
           count(*) FILTER (WHERE p."isActive" AND ${isIncomplete(today)})::int
             AS incomplete,
           count(*) FILTER (WHERE ${hasBirthday(today)})::int AS birthdays
      FROM "Patient" p WHERE p."clinicId" = ${clinicId}`;
  return counts ?? { active: 0, inactive: 0, incomplete: 0, birthdays: 0 };
}

/** O menor e o responsável ligado a ele usam o mesmo celular, e tudo bem. */
const isLinked = (today: string) => sql`
  EXISTS (SELECT 1 FROM "PatientGuardian" g
           WHERE g."clinicId" = a."clinicId" AND g."endedAt" IS NULL
             AND ((g."patientId" = a."id" AND g."guardianPatientId" = b."id"
                   AND ${isMinor(today, sql`a`)})
               OR (g."patientId" = b."id" AND g."guardianPatientId" = a."id"
                   AND ${isMinor(today, sql`b`)})))`;

/**
 * Os pares de cadastros ativos que podem ser da mesma pessoa: o mesmo celular
 * próprio, ou o mesmo nome e a mesma data de nascimento. `which` diz de quem é
 * o `a`, para um par não vir duas vezes.
 */
const duplicatePairs = ({ clinicId, today }: Scope, which: Prisma.Sql) => sql`
  SELECT a."id" AS "patientId", a."name" AS "ownName", b."id", b."name",
         a."searchName" AS "ownKey", b."searchName" AS "key",
         'PHONE' AS reason, a."phone"
    FROM "Patient" a
    JOIN "Patient" b ON b."clinicId" = a."clinicId" AND b."phone" = a."phone"
   WHERE a."clinicId" = ${clinicId} AND a."isActive" AND b."isActive"
     AND ${which} AND NOT ${isLinked(today)}
  UNION ALL
  SELECT a."id", a."name", b."id", b."name", a."searchName", b."searchName",
         'NAME_AND_BIRTH', NULL
    FROM "Patient" a
    JOIN "Patient" b ON b."clinicId" = a."clinicId"
     AND b."searchName" = a."searchName" AND b."birthDate" = a."birthDate"
   WHERE a."clinicId" = ${clinicId} AND a."isActive" AND b."isActive"
     AND a."phone" IS DISTINCT FROM b."phone"
     AND ${which} AND NOT ${isLinked(today)}`;

export interface DuplicatesSummary {
  /** Quantos pares. */
  count: number;
  /** O primeiro, pela ordem dos nomes. */
  first: {
    names: [string, string];
    reason: DuplicateReason;
    /** Só quando o celular é o mesmo. */
    phone: string | null;
  } | null;
}

export async function summarizeDuplicates(
  tx: Tx,
  scope: Scope,
): Promise<DuplicatesSummary> {
  // O `a` é o primeiro do par na ordem dos nomes.
  const once = sql`(a."searchName", a."id" COLLATE "C") < (b."searchName", b."id" COLLATE "C")`;
  const [first] = await tx.$queryRaw<
    {
      count: number;
      ownName: string;
      name: string;
      reason: DuplicateReason;
      phone: string | null;
    }[]
  >`
    SELECT d."ownName", d."name", d.reason, d."phone",
           (count(*) OVER ())::int AS count
      FROM (${duplicatePairs(scope, once)}) d
     ORDER BY d."ownKey", d."key", d."patientId", d."id" LIMIT 1`;
  if (!first) return { count: 0, first: null };
  const { count, ownName, name, reason, phone } = first;
  return { count, first: { names: [ownName, name], reason, phone } };
}

export interface Duplicate {
  id: string;
  name: string;
  reason: DuplicateReason;
}

/** Os possíveis duplicados de cada um destes pacientes. */
export async function duplicatesOf(
  tx: Tx,
  scope: Scope,
  ids: string[],
): Promise<Map<string, Duplicate[]>> {
  const found = new Map<string, Duplicate[]>();
  if (ids.length === 0) return found;
  const these = sql`a."id" = ANY (${ids}::text[]) AND a."id" <> b."id"`;
  const rows = await tx.$queryRaw<(Duplicate & { patientId: string })[]>`
    SELECT d."patientId", d."id", d."name", d.reason
      FROM (${duplicatePairs(scope, these)}) d
     ORDER BY d."key", d."id"`;
  for (const { patientId, id, name, reason } of rows) {
    found.set(patientId, [
      ...(found.get(patientId) ?? []),
      { id, name, reason },
    ]);
  }
  return found;
}

export interface SuggestedRow {
  id: string;
  name: string;
  contactPhone: string | null;
  cpf: string | null;
  /** `aaaa-mm-dd`. */
  birthDate: string | null;
  isActive: boolean;
}

/** As sugestões da busca: ativos primeiro, e depois por nome. */
export async function findSuggestions(
  tx: Tx,
  { clinicId, today }: Scope,
  { search = '', adultsOnly, exceptId }: SuggestPatientsDto,
): Promise<SuggestedRow[]> {
  const digits = digitsOf(search);
  if (
    digits === null ? search.length < MIN_LETTERS : digits.length < MIN_DIGITS
  ) {
    return [];
  }
  const parts = [sql`p."clinicId" = ${clinicId}`, matches(search, today)];
  if (exceptId) parts.push(sql`p."id" <> ${exceptId}`);
  if (adultsOnly) {
    parts.push(
      sql`p."isActive" AND p."birthDate" <= ${adultBornUntil(today)}::date`,
    );
  }
  return tx.$queryRaw<SuggestedRow[]>`
    SELECT p."id", p."name", ${contactPhone(today)} AS "contactPhone", p."cpf",
           to_char(p."birthDate", 'YYYY-MM-DD') AS "birthDate", p."isActive"
      FROM "Patient" p
     WHERE ${Prisma.join(parts, ' AND ')}
     ORDER BY p."isActive" DESC, p."searchName", p."id"
     LIMIT ${MAX_SUGGESTIONS}::int`;
}
