import { Prisma } from '@prisma/client';

/**
 * Tipos de tabela do RLS e a regra de cada um, como no modelo geral do banco
 * (`docs/database/modelo-geral.md`, seção RLS). A política em SQL de cada
 * tipo fica na migration da tabela.
 */
export const RLS_TABLE_TYPES = {
  C: 'da clínica: clinicId = app.clinic_id',
  CC: 'conteúdo clínico: a regra C, e nada no acesso de suporte',
  CP: 'da clínica, lida pela plataforma: a regra C, ou app.platform_role preenchido',
  U: 'da conta: userId = app.user_id, e a plataforma também lê',
  P: 'da plataforma: todos leem, só o SUPER_ADMIN grava',
  PO: 'só da plataforma: app.platform_role preenchido',
  T: 'por token, antes do login: o proxy não grava os GUCs',
} as const;

export type RlsTableType = keyof typeof RLS_TABLE_TYPES;

/**
 * Catálogo do RLS: cada modelo do Prisma e o tipo da sua tabela. O typecheck
 * exige todos os modelos do `schema.prisma`, então uma tabela nova só compila
 * depois de entrar aqui, com a política do tipo na migration.
 */
export const RLS_CATALOG = {} as const satisfies Record<
  Prisma.ModelName,
  RlsTableType
>;

/** Os modelos do `schema.prisma`, pelos nomes. */
export const PRISMA_MODELS: readonly string[] = Object.values<string>(
  Prisma.ModelName,
);

/** O delegate do Prisma de um modelo: `ClinicMember` vira `clinicMember`. */
export function delegateName(model: string): string {
  return model.charAt(0).toLowerCase() + model.slice(1);
}

/**
 * Os delegates que o proxy do RLS embrulha: todos os modelos, menos os do
 * tipo T. Um modelo que faltar no catálogo também é embrulhado.
 */
export function rlsDelegates(
  models: readonly string[] = PRISMA_MODELS,
  catalog: Readonly<Record<string, RlsTableType | undefined>> = RLS_CATALOG,
): ReadonlySet<string> {
  return new Set(
    models.filter((model) => catalog[model] !== 'T').map(delegateName),
  );
}
