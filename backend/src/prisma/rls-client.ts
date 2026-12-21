import type { Prisma } from '@prisma/client';
import {
  currentRequestContext,
  type RequestContextStore,
} from '../common/context/request-context';
import { rlsDelegates } from './rls-catalog';

/**
 * Consulta feita fora de uma requisição e fora dos `runAs...()`. Sem contexto,
 * o proxy recusa em vez de mandar os GUCs vazios: uma tarefa que esqueceu o
 * contexto falha à vista, e não "roda e não acha nada".
 */
export class MissingRlsContextError extends Error {
  constructor() {
    super(
      'Consulta ao banco sem o contexto do RLS. Fora de uma requisição, rode o código dentro de runAsSystem(), runAsClinic() ou runAsUser().',
    );
    this.name = 'MissingRlsContextError';
  }
}

/** Os valores dos 4 GUCs, já em texto, como o `set_config` recebe. */
export interface RlsSettings {
  userId: string;
  clinicId: string;
  platformRole: string;
  supportAccess: 'true' | 'false';
}

/**
 * Os GUCs de um contexto. O que falta vira texto vazio, que as funções do
 * banco (`app_user_id()` e as outras) leem como NULL: nenhuma linha passa.
 */
export function rlsSettings(store: RequestContextStore): RlsSettings {
  return {
    userId: store.userId ?? '',
    clinicId: store.clinicId ?? '',
    platformRole: store.platformRole ?? '',
    supportAccess: store.supportAccessId ? 'true' : 'false',
  };
}

// Guarda, na operação embrulhada, a operação crua do Prisma. Um
// `$transaction([...])` usa a crua, para não abrir uma transação dentro da
// outra.
const RAW_OPERATION = Symbol('rlsRawOperation');

/** Os métodos de SQL cru do cliente, que também recebem os GUCs. */
const RAW_QUERY_METHODS: ReadonlySet<string> = new Set([
  '$queryRaw',
  '$queryRawUnsafe',
  '$queryRawTyped',
  '$executeRaw',
  '$executeRawUnsafe',
]);

type Callback = ((value: unknown) => unknown) | null | undefined;

// Um "thenable": o `await` só precisa do `then`. Não estende o PromiseLike de
// propósito, porque o `then` genérico dele não aceita esta implementação.
interface WrappedOperation {
  [RAW_OPERATION]: unknown;
  then(onFulfilled?: Callback, onRejected?: Callback): Promise<unknown>;
  catch(onRejected?: Callback): Promise<unknown>;
  finally(onFinally?: (() => void) | null): Promise<unknown>;
}

// O pedaço do cliente que o proxy chama. O resto passa direto.
interface PrismaLike {
  $transaction(arg: unknown, options?: unknown): Promise<unknown>;
  $queryRaw(
    query: TemplateStringsArray | Prisma.Sql,
    ...values: unknown[]
  ): unknown;
}

function isWrapped(value: unknown): value is WrappedOperation {
  return typeof value === 'object' && value !== null && RAW_OPERATION in value;
}

export interface RlsClientOptions {
  /** De onde vem o contexto. Padrão: o da requisição (`AsyncLocalStorage`). */
  getStore?: () => RequestContextStore | undefined;
  /** Os delegates embrulhados. Padrão: todos os modelos, menos os do tipo T. */
  delegates?: ReadonlySet<string>;
}

/**
 * Embrulha o cliente do Prisma para gravar os 4 GUCs do RLS (`app.user_id`,
 * `app.clinic_id`, `app.platform_role` e `app.support_access`) no começo de
 * cada transação, com `set_config(..., true)`, que vale só até o fim dela.
 * Cobre:
 * - cada operação de modelo, que vira `$transaction([GUCs, operação])`;
 * - a `$transaction` interativa (os GUCs no `tx`, antes do callback) e a em
 *   lote (os GUCs como primeiro comando);
 * - o SQL cru chamado direto no cliente.
 * Quem usa o cliente não muda nada: `prisma.modelo.findMany()` e
 * `prisma.$transaction(...)` continuam iguais.
 */
export function createRlsClient<T extends object>(
  base: T,
  options: RlsClientOptions = {},
): T {
  const client = base as unknown as PrismaLike;
  const getStore = options.getStore ?? currentRequestContext;
  const delegates = options.delegates ?? rlsDelegates();
  const wrappedDelegates = new Map<string, object>();

  // Os GUCs, por parâmetro do `set_config`: nada de texto montado.
  const setConfig = (
    target: PrismaLike,
    store: RequestContextStore,
  ): unknown => {
    const gucs = rlsSettings(store);
    return target.$queryRaw`
      SELECT set_config('app.user_id', ${gucs.userId}, true) AS user_id,
             set_config('app.clinic_id', ${gucs.clinicId}, true) AS clinic_id,
             set_config('app.platform_role', ${gucs.platformRole}, true) AS platform_role,
             set_config('app.support_access', ${gucs.supportAccess}, true) AS support_access`;
  };

  // Uma operação avulsa vira `[GUCs, operação]` numa transação em lote, na
  // mesma conexão, e devolve só o resultado da operação. O contexto é o de
  // quando a operação foi criada, não o de quando ela roda. Como no Prisma,
  // ela só roda no primeiro `then`, e uma vez só.
  const wrapOperation = (raw: unknown): WrappedOperation => {
    const store = getStore();
    let execute: () => Promise<unknown>;
    if (store) {
      execute = () =>
        client
          .$transaction([setConfig(client, store), raw])
          .then((results) => (results as unknown[])[1]);
    } else {
      // O erro nasce aqui, para a pilha apontar quem esqueceu o contexto.
      const missing = new MissingRlsContextError();
      execute = () => Promise.reject(missing);
    }
    let result: Promise<unknown> | undefined;
    const run = (): Promise<unknown> => (result ??= execute());
    return {
      [RAW_OPERATION]: raw,
      then: (onFulfilled, onRejected) => run().then(onFulfilled, onRejected),
      catch: (onRejected) => run().catch(onRejected),
      finally: (onFinally) => run().finally(onFinally),
    };
  };

  const wrapDelegate = (delegate: object): object =>
    new Proxy(delegate, {
      get(target, prop, receiver) {
        const original: unknown = Reflect.get(target, prop, receiver);
        if (typeof original !== 'function') return original;
        return (...args: unknown[]) =>
          wrapOperation(
            (original as (...a: unknown[]) => unknown).apply(target, args),
          );
      },
    });

  const transaction = (arg: unknown, txOptions?: unknown): Promise<unknown> => {
    const store = getStore();
    if (!store) return Promise.reject(new MissingRlsContextError());
    // Interativa: os GUCs são o primeiro comando do `tx`, e o callback roda
    // na mesma conexão.
    if (typeof arg === 'function') {
      return client.$transaction(async (tx: unknown) => {
        await setConfig(tx as PrismaLike, store);
        return (arg as (tx: unknown) => unknown)(tx);
      }, txOptions);
    }
    // Em lote: os GUCs vão na frente, as operações embrulhadas entram cruas,
    // e o resultado volta sem o dos GUCs.
    if (Array.isArray(arg)) {
      const operations = arg.map((item: unknown) =>
        isWrapped(item) ? item[RAW_OPERATION] : item,
      );
      return client
        .$transaction([setConfig(client, store), ...operations], txOptions)
        .then((results) => (results as unknown[]).slice(1));
    }
    return client.$transaction(arg, txOptions);
  };

  const handler: ProxyHandler<object> = {
    get(target, prop, receiver) {
      if (prop === '$transaction') return transaction;

      // O `$extends` montaria um cliente novo a partir do original, fora
      // deste proxy e sem os GUCs.
      if (prop === '$extends') {
        return () => {
          throw new Error(
            'O $extends criaria um cliente do Prisma sem o RLS. Mude o createRlsClient() em vez de estender o cliente.',
          );
        };
      }

      // SQL cru chamado direto no cliente. Dentro de uma `$transaction`
      // interativa, o `tx.$queryRaw` não passa por aqui: os GUCs já estão no
      // `tx`.
      if (typeof prop === 'string' && RAW_QUERY_METHODS.has(prop)) {
        const rawMethod = Reflect.get(target, prop, receiver) as (
          ...a: unknown[]
        ) => unknown;
        return (...args: unknown[]) =>
          wrapOperation(rawMethod.apply(target, args));
      }

      if (typeof prop === 'string' && delegates.has(prop)) {
        let wrapped = wrappedDelegates.get(prop);
        if (!wrapped) {
          const delegate: unknown = Reflect.get(target, prop, receiver);
          if (typeof delegate !== 'object' || delegate === null) {
            return delegate;
          }
          wrapped = wrapDelegate(delegate);
          wrappedDelegates.set(prop, wrapped);
        }
        return wrapped;
      }

      const value: unknown = Reflect.get(target, prop, receiver);
      if (prop === 'constructor' || typeof value !== 'function') return value;
      return (value as (...a: unknown[]) => unknown).bind(target);
    },
  };

  return new Proxy(base, handler) as T;
}
