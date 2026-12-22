import { ApiError } from '@/lib/api/api-error';
import { apiUrl } from '@/lib/api/api-url';

/**
 * Os erros do front no registro de erros da API. O envio usa o `fetch` puro: a
 * tela de erro não pode depender do resto do sistema estar funcionando.
 */

/** `screen`: a moldura ficou de pé. `page`: a página toda. `loose`: nada caiu. */
export type ClientErrorKind = 'screen' | 'page' | 'loose';

export interface ClientErrorReport {
  /** O que a pessoa passa ao suporte. A API o guarda como ID do pedido. */
  code: string;
  body: {
    message: string;
    stack?: string;
    path: string;
    kind: ClientErrorKind;
  };
}

/** Tetos da API. */
const MESSAGE_MAX = 500;
const STACK_MAX = 8000;
const PATH_MAX = 300;

/** Erros diferentes de cada tipo por abertura da página. */
export const MAX_REPORTS_PER_KIND = 10;

const reports = new Map<string, ClientErrorReport>();
const sent = new Set<ClientErrorReport>();

/** Sem 0, O, 1, I e L, que se confundem ao ditar. */
const CODE_LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const text = Array.from(bytes, (n) => CODE_LETTERS[n % CODE_LETTERS.length]);
  return `${text.slice(0, 4).join('')}-${text.slice(4).join('')}`;
}

function describe(error: unknown): { message: string; stack?: string } {
  if (!(error instanceof Error))
    return { message: `Lançado: ${String(error)}` };
  const message =
    error instanceof ApiError
      ? `API ${error.status ?? ''} ${error.code}: ${error.message}`
      : error.message || error.name;
  return { message, stack: error.stack };
}

/**
 * Prepara o envio de um erro. O mesmo erro na mesma tela devolve o mesmo
 * código, para o que a pessoa vê bater com o que foi mandado. Passado o teto,
 * devolve `null`.
 */
export function prepareClientError(
  error: unknown,
  kind: ClientErrorKind,
): ClientErrorReport | null {
  const { message, stack } = describe(error);
  const body = {
    message: message.slice(0, MESSAGE_MAX),
    ...(stack && { stack: stack.slice(0, STACK_MAX) }),
    path: window.location.pathname.slice(0, PATH_MAX),
    kind,
  };
  const key = JSON.stringify([kind, body.path, body.message]);
  const known = reports.get(key);
  if (known) return known;

  const sameKind = [...reports.values()].filter((r) => r.body.kind === kind);
  if (sameKind.length >= MAX_REPORTS_PER_KIND) return null;
  const report = { code: newCode(), body };
  reports.set(key, report);
  return report;
}

/** Manda o erro, uma vez só. Uma falha no envio é ignorada. */
export function sendClientError(report: ClientErrorReport | null): void {
  if (!report || sent.has(report)) return;
  sent.add(report);
  fetch(apiUrl('/client-errors'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Request-Id': report.code,
    },
    body: JSON.stringify(report.body),
    credentials: 'include',
    // O envio termina mesmo que a pessoa saia da página.
    keepalive: true,
  }).catch(() => undefined);
}

/** Só para os testes. */
export function resetClientErrors(): void {
  reports.clear();
  sent.clear();
}
