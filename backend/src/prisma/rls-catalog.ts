import { Prisma } from '@prisma/client';
import type { RlsPolicy } from './rls-policies';

/**
 * Tipos de tabela do RLS e a regra de cada um, como no modelo geral do banco
 * (`docs/database/modelo-geral.md`, seção RLS). A migration da tabela chama a
 * função `enable_rls()` do banco com o tipo, menos no tipo T.
 */
export const RLS_TABLE_TYPES = {
  C: 'da clínica: clinicId = app.clinic_id',
  CC: 'conteúdo clínico: a regra C, e nada no acesso de suporte',
  CP: 'da clínica, lida pela plataforma: a regra C; a plataforma lê todas, e só o SUPER_ADMIN e o SYSTEM gravam',
  U: 'da conta: userId = app.user_id, e a plataforma também lê',
  P: 'da plataforma: todos leem, até antes do login, e só o SUPER_ADMIN grava',
  PO: 'só da plataforma: app.platform_role preenchido',
  T: 'por token, antes do login: sem RLS, e o proxy não grava os GUCs',
} as const;

export type RlsTableType = keyof typeof RLS_TABLE_TYPES;

/**
 * Catálogo do RLS: cada modelo do Prisma e o tipo da sua tabela. O typecheck
 * exige todos os modelos do `schema.prisma`, então uma tabela nova só compila
 * depois de entrar aqui, com a política do tipo na migration.
 */
export const RLS_CATALOG = {
  ErrorLog: 'PO',
  ErrorLogHourly: 'PO',
  ErrorLogUser: 'PO',
  RateLimitHit: 'T',
  CspViolation: 'PO',
  User: 'U',
  UserTwoFactor: 'U',
  Session: 'U',
  EmailChangeRequest: 'U',
  Clinic: 'CP',
  ClinicMember: 'CP',
  EmailLog: 'PO',
  EmailSuppression: 'PO',
  AuditLog: 'C',
  PlatformAuditLog: 'PO',
  Notification: 'U',
  LegalDocumentVersion: 'P',
  LegalAcceptance: 'CP',
  PendingSignup: 'T',
  PriceTable: 'P',
  Subscription: 'CP',
  PriceChange: 'CP',
  ClinicInvite: 'CP',
  SeatChange: 'CP',
  OwnershipTransfer: 'C',
  TwoFactorRequirement: 'CP',
  SubscriptionNotice: 'C',
  CronExecution: 'PO',
  SupportAccess: 'CP',
  SupportAccessView: 'CP',
  StoredFile: 'C',
  ClinicSlugChange: 'CP',
  ClinicSettings: 'C',
  BusinessHours: 'C',
  NationalHoliday: 'P',
  ClinicClosure: 'C',
  ServiceCategory: 'C',
  Service: 'C',
  ProfessionalProfile: 'C',
  WorkSchedule: 'C',
  ProfessionalService: 'C',
  Patient: 'C',
  PatientGuardian: 'C',
  PatientTag: 'C',
  PatientTagAssignment: 'C',
} as const satisfies Record<Prisma.ModelName, RlsTableType>;

/**
 * A coluna do dono, quando não é a padrão do tipo (`clinicId` em C, CC e CP;
 * `userId` em U). Na própria `Clinic`, por exemplo, é o `id`. A migration
 * passa a mesma coluna para o `enable_rls()`.
 */
export const RLS_KEY_COLUMNS: Readonly<
  Partial<Record<Prisma.ModelName, string>>
> = { Clinic: 'id' };

/**
 * Tabelas com regra própria, no lugar da política do tipo, e as políticas
 * esperadas, como o Postgres as devolve no `pg_policies`. A migration cria
 * essas políticas à mão, sem o `enable_rls()`, mas liga e força o RLS do
 * mesmo jeito.
 */
export const RLS_OWN_RULES: Readonly<
  Partial<Record<Prisma.ModelName, readonly RlsPolicy[]>>
> = {
  // A pessoa, a plataforma e quem está na mesma clínica ativa leem. Só a
  // própria pessoa grava.
  User: [
    {
      name: 'rls_read',
      cmd: 'SELECT',
      using:
        '((id = app_user_id()) OR (app_platform_role() IS NOT NULL) OR (EXISTS ( SELECT 1 FROM "ClinicMember" m WHERE ((m."userId" = "User".id) AND (m."clinicId" = app_clinic_id())))))',
      check: null,
    },
    {
      name: 'rls_write',
      cmd: 'ALL',
      using: '(id = app_user_id())',
      check: '(id = app_user_id())',
    },
  ],
};

/**
 * Tabelas só de inclusão, como a auditoria. A migration chama o
 * `make_insert_only()` do banco: o gatilho recusa UPDATE e DELETE, e o papel
 * da API fica só com INSERT e SELECT.
 */
export const INSERT_ONLY_MODELS: readonly Prisma.ModelName[] = [
  'AuditLog',
  'PlatformAuditLog',
  'SeatChange',
];

/**
 * Tabelas da pessoa (tipo U) que dizem de qual clínica é cada linha. O que há
 * nelas é só dela, e ela vê o de todas as clínicas: o aviso de uma clínica
 * aparece no seletor com outra aberta.
 */
export const PERSONAL_BY_CLINIC: readonly Prisma.ModelName[] = ['Notification'];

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
