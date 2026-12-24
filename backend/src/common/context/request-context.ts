import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Papéis da equipe da plataforma que uma pessoa logada pode ter. O `SYSTEM`
 * fica de fora: só o `runAsSystem()` o grava.
 */
export type StaffRole = 'SUPER_ADMIN' | 'ATTENDANT';

/** Valores do GUC `app.platform_role`, os mesmos que o `app_platform_role()` aceita. */
export type PlatformRole = StaffRole | 'SYSTEM';

/**
 * De onde vem o contexto:
 * - `request`: uma requisição HTTP. Nasce vazio no gancho do Fastify, antes
 *   dos guards, e o guard de login grava quem pede;
 * - `system`: o `runAsSystem()`, acima das clínicas;
 * - `clinic`: o `runAsClinic()`, uma clínica de cada vez, nas tarefas
 *   agendadas;
 * - `user`: o `runAsUser()`, uma pessoa antes do login (cadastro, convite).
 */
export type RequestContextKind = 'request' | 'system' | 'clinic' | 'user';

/** Quem está no acesso de suporte ("ver como"), e como quem. */
export interface SupportActor {
  readonly accessId: string;
  readonly clinicId: string;
  /** Quem é, da equipe da plataforma. */
  readonly staffId: string;
  readonly viewedAsUserId: string;
}

/** Quem pede e de qual clínica: a origem dos GUCs do RLS. */
export interface RequestContextStore {
  readonly kind: RequestContextKind;
  /** Quem está logado (`app.user_id`). */
  readonly userId?: string;
  /** A clínica ativa (`app.clinic_id`). */
  readonly clinicId?: string;
  /** O papel na plataforma (`app.platform_role`). */
  readonly platformRole?: PlatformRole;
  /** O acesso de suporte ("ver como") em andamento. Liga o `app.support_access`. */
  readonly support?: SupportActor;
}

/** O que o guard de login grava no contexto da requisição. */
export interface RequestIdentity {
  userId?: string;
  clinicId?: string;
  platformRole?: StaffRole;
  support?: SupportActor;
}

type MutableStore = {
  -readonly [K in keyof RequestContextStore]: RequestContextStore[K];
};

const STAFF_ROLES: ReadonlySet<string> = new Set(['SUPER_ADMIN', 'ATTENDANT']);

// Um armazenamento por processo. O proxy do RLS lê daqui a cada consulta.
const storage = new AsyncLocalStorage<RequestContextStore>();

/** O contexto em andamento, ou `undefined` fora de uma requisição e dos `runAs...`. */
export function currentRequestContext(): RequestContextStore | undefined {
  return storage.getStore();
}

// UUID em minúsculas, como o banco gera. As políticas comparam o id como
// texto, então um UUID em maiúsculas não acharia nada, sem erro nenhum.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Confere o id antes de ele virar GUC. A mensagem não repete o valor, que
 * pode ser um dado pessoal passado por engano (um e-mail, por exemplo).
 */
function requireId(value: unknown, what: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) {
    throw new Error(`${what} precisa de um id em UUID, com letras minúsculas.`);
  }
  return value;
}

/**
 * Abre o contexto de uma requisição, ainda sem ninguém: os GUCs ficam vazios
 * e o banco nega as tabelas com RLS até o guard de login gravar quem pede.
 * Quem chama é o gancho do Fastify (`request-context.plugin.ts`).
 */
export function runInRequestContext<T>(callback: () => T): T {
  return storage.run({ kind: 'request' }, callback);
}

/**
 * Grava quem pede no contexto da requisição em andamento. Os guards, os
 * interceptors e a rota da mesma requisição passam a ver estes valores.
 * Só vale dentro de uma requisição HTTP: um `runAs...` não muda.
 */
export function setRequestIdentity(identity: RequestIdentity): void {
  const store = storage.getStore();
  if (store?.kind !== 'request') {
    throw new Error(
      'setRequestIdentity() só vale dentro de uma requisição HTTP, fora dos runAs...().',
    );
  }
  if (
    identity.platformRole !== undefined &&
    !STAFF_ROLES.has(identity.platformRole)
  ) {
    throw new Error(
      `Papel da plataforma inválido numa requisição: ${String(identity.platformRole)}.`,
    );
  }
  for (const key of ['userId', 'clinicId'] as const) {
    if (identity[key] !== undefined) {
      requireId(identity[key], `setRequestIdentity({ ${key} })`);
    }
  }
  for (const id of Object.values(identity.support ?? {})) {
    requireId(id, 'setRequestIdentity({ support })');
  }
  Object.assign(store as MutableStore, identity);
}

/**
 * O que é do acesso de suporte continua sendo, mesmo quando o código troca de
 * contexto: o conteúdo clínico segue fechado, e a auditoria sabe quem foi.
 */
const inheritSupport = () => {
  const support = storage.getStore()?.support;
  return support && { support };
};

/**
 * Roda o código como o sistema (`app.platform_role = SYSTEM`), acima das
 * clínicas: ler a lista de clínicas, gravar nas tabelas da plataforma. Não
 * abre as tabelas das clínicas (tipo C): para elas, o `runAsClinic()`.
 */
export function runAsSystem<T>(callback: () => T): T {
  return storage.run(
    Object.freeze({
      kind: 'system',
      platformRole: 'SYSTEM',
      ...inheritSupport(),
    }),
    callback,
  );
}

/**
 * Roda o código como a clínica indicada, sem papel da plataforma: vê só ela,
 * como alguém da própria clínica. É o caminho das tarefas agendadas, uma
 * clínica de cada vez.
 */
export function runAsClinic<T>(clinicId: string, callback: () => T): T {
  return storage.run(
    Object.freeze({
      kind: 'clinic',
      clinicId: requireId(clinicId, 'runAsClinic()'),
      ...inheritSupport(),
    }),
    callback,
  );
}

/**
 * Roda o código como uma pessoa que ainda não está logada (cadastro, aceite
 * de convite): o RLS deixa ver e gravar só o que é dela.
 */
export function runAsUser<T>(userId: string, callback: () => T): T {
  return storage.run(
    Object.freeze({
      kind: 'user',
      userId: requireId(userId, 'runAsUser()'),
      ...inheritSupport(),
    }),
    callback,
  );
}

/**
 * Como uma pessoa dentro de uma clínica: grava na conta dela e na clínica, na
 * mesma transação. É o caminho de quem aceita um convite e do que a equipe muda
 * na conta de alguém. Quem chama confere antes se pode.
 */
export function runAsUserInClinic<T>(
  userId: string,
  clinicId: string,
  callback: () => T,
): T {
  return storage.run(
    Object.freeze({
      kind: 'user',
      userId: requireId(userId, 'runAsUserInClinic()'),
      clinicId: requireId(clinicId, 'runAsUserInClinic()'),
      ...inheritSupport(),
    }),
    callback,
  );
}
