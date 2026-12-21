import type { RlsTableType } from './rls-catalog';

/**
 * As políticas que a função `enable_rls()` do banco cria para cada tipo de
 * tabela, escritas como o Postgres as devolve no `pg_policies` (expressões
 * entre parênteses, funções sem o esquema e textos com `::text`). O teste do
 * catálogo compara o banco com estas, então elas são escritas aqui à parte, e
 * não copiadas da função: uma mudança na função que não passe por aqui quebra
 * o teste.
 */

/** Os tipos com RLS. O tipo T fica sem RLS e sem política. */
export type RlsGuardedType = Exclude<RlsTableType, 'T'>;

/** Comando de uma política, como o `pg_policies.cmd`. */
export type RlsPolicyCommand =
  'ALL' | 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE';

/** Uma política: o nome, o comando e as expressões `USING` e `WITH CHECK`. */
export interface RlsPolicy {
  name: string;
  cmd: RlsPolicyCommand;
  using: string | null;
  check: string | null;
}

/** A coluna do dono de cada tipo, quando a tabela não diz outra. */
export const DEFAULT_KEY_COLUMN: Readonly<
  Record<RlsGuardedType, string | null>
> = {
  C: 'clinicId',
  CC: 'clinicId',
  CP: 'clinicId',
  U: 'userId',
  P: null,
  PO: null,
};

/**
 * O nome de uma coluna como o Postgres o escreve numa expressão: sem aspas só
 * quando é todo em minúsculas, números e `_`, como o `quote_ident()`. As
 * palavras reservadas também ganham aspas no Postgres; elas não servem de
 * coluna do dono aqui.
 */
export function quoteColumn(column: string): string {
  return /^[a-z_][a-z0-9_]*$/.test(column)
    ? column
    : `"${column.replace(/"/g, '""')}"`;
}

const PLATFORM_READS = '(app_platform_role() IS NOT NULL)';
const PLATFORM_WRITES =
  "(app_platform_role() = ANY (ARRAY['SUPER_ADMIN'::text, 'SYSTEM'::text]))";
const SUPER_ADMIN_ONLY = "(app_platform_role() = 'SUPER_ADMIN'::text)";
const NO_SUPPORT_ACCESS = '(NOT app_support_access())';

const all = (rule: string): RlsPolicy => ({
  name: 'rls_all',
  cmd: 'ALL',
  using: rule,
  check: rule,
});
const read = (rule: string): RlsPolicy => ({
  name: 'rls_read',
  cmd: 'SELECT',
  using: rule,
  check: null,
});
const write = (rule: string): RlsPolicy => ({
  name: 'rls_write',
  cmd: 'ALL',
  using: rule,
  check: rule,
});

/**
 * As políticas esperadas de uma tabela do tipo dado, com a coluna do dono
 * (o padrão do tipo, ou a da tabela, como o `id` da `Clinic`), em ordem de
 * nome.
 */
export function expectedPolicies(
  type: RlsGuardedType,
  keyColumn: string | null = DEFAULT_KEY_COLUMN[type],
): RlsPolicy[] {
  if (type === 'P' || type === 'PO') {
    if (keyColumn !== null) {
      throw new Error(`O tipo ${type} não tem coluna de dono.`);
    }
    return type === 'P'
      ? [read('true'), write(SUPER_ADMIN_ONLY)]
      : [all(PLATFORM_READS)];
  }
  if (!keyColumn) {
    throw new Error(`O tipo ${type} precisa da coluna do dono.`);
  }
  const fn = type === 'U' ? 'app_user_id()' : 'app_clinic_id()';
  const owner = `(${quoteColumn(keyColumn)} = ${fn})`;
  switch (type) {
    case 'C':
      return [all(owner)];
    case 'CC':
      return [all(`(${owner} AND ${NO_SUPPORT_ACCESS})`)];
    case 'CP':
      return [
        read(`(${owner} OR ${PLATFORM_READS})`),
        write(`(${owner} OR ${PLATFORM_WRITES})`),
      ];
    case 'U':
      return [read(`(${owner} OR ${PLATFORM_READS})`), write(owner)];
  }
}
