/** Um aviso de CSP pronto para gravar, sem dados da pessoa. */
export interface CspViolationRecord {
  documentUri: string;
  directive: string;
  /** Uma palavra (`inline`, `eval`) ou o endereço do que foi bloqueado. */
  blockedUri: string;
  disposition: string;
  sourceFile: string | null;
  lineNumber: number | null;
  columnNumber: number | null;
}

/** Tetos das colunas do `CspViolation`. */
const URI_MAX = 500;
const DIRECTIVE_MAX = 120;
const INT_MAX = 2_147_483_647;

const DIRECTIVE = /^[a-z][a-z-]*$/;
const KEYWORD = /^[a-z][a-z-]*$/;
const EXTENSION = /^[a-z-]*extension:?(\/\/|$)/i;

/** Um trecho do caminho que parece um id ou um token, e não um nome. */
function looksLikeId(segment: string): boolean {
  if (/^\d+$/.test(segment)) return true;
  if (segment.includes('.')) return false;
  return (
    (segment.length >= 8 && /\d/.test(segment)) ||
    (segment.length >= 20 && !segment.includes('-'))
  );
}

/**
 * O endereço sem query nem `#`, com os ids e tokens trocados por `:id`. Um
 * endereço que não é http fica só com o esquema (`data`, `blob`).
 */
function normalizeUrl(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) {
    return url.protocol.slice(0, -1);
  }
  const path = url.pathname
    .split('/')
    .map((segment) => (looksLikeId(segment) ? ':id' : segment))
    .join('/');
  return `${url.protocol}//${url.host}${path}`.slice(0, URI_MAX);
}

/** Um arquivo que veio de um endereço que não é nosso. */
function isForeign(source: string, origins: readonly string[]): boolean {
  if (!URL.canParse(source)) return false;
  const url = new URL(source);
  return /^https?:$/.test(url.protocol) && !origins.includes(url.origin);
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function position(value: unknown): number | null {
  return Number.isInteger(value) &&
    (value as number) > 0 &&
    (value as number) <= INT_MAX
    ? (value as number)
    : null;
}

/**
 * Lê o aviso que o navegador manda pelo `report-uri`:
 * `{ "csp-report": { "document-uri", "effective-directive", ... } }`.
 * Devolve `null` quando ele não serve: formato errado, página que não é nossa
 * ou bloqueio causado por uma extensão do navegador ou por um antivírus.
 */
export function normalizeCspReport(
  body: unknown,
  origins: readonly string[],
): CspViolationRecord | null {
  const report = (body as { 'csp-report'?: unknown } | null)?.['csp-report'];
  if (typeof report !== 'object' || report === null) return null;
  const fields = report as Record<string, unknown>;

  const document = text(fields['document-uri']);
  if (!document || !URL.canParse(document)) return null;
  if (!origins.includes(new URL(document).origin)) return null;

  // Os navegadores antigos mandam a diretiva inteira ("img-src 'self'").
  const directive = (
    text(fields['effective-directive']) ?? text(fields['violated-directive'])
  )?.split(' ')[0];
  if (!directive || !DIRECTIVE.test(directive)) return null;

  const blocked = text(fields['blocked-uri']) ?? '';
  const source = text(fields['source-file']);
  if (EXTENSION.test(blocked) || (source && EXTENSION.test(source))) {
    return null;
  }
  // Um antivírus injeta o próprio script na página, e a CSP bloqueia o que ele
  // tenta embutir. Só o embutido é ignorado: o mesmo script também intercepta
  // as nossas chamadas, e o bloqueio de uma delas interessa.
  if (blocked === 'inline' && source && isForeign(source, origins)) return null;

  return {
    documentUri: normalizeUrl(document) as string,
    directive: directive.slice(0, DIRECTIVE_MAX),
    blockedUri: KEYWORD.test(blocked)
      ? blocked.slice(0, URI_MAX)
      : (normalizeUrl(blocked) ?? ''),
    disposition: fields.disposition === 'report' ? 'report' : 'enforce',
    sourceFile: source ? normalizeUrl(source) : null,
    lineNumber: position(fields['line-number']),
    columnNumber: position(fields['column-number']),
  };
}
