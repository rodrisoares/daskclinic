/**
 * Redação de PII em strings antes de logar/persistir (LGPD). Aplicado na
 * `message` e no `stack` do `ErrorLog`, que o super admin vê, e nos logs.
 *
 * Conservador de propósito: redige apenas vetores de alto sinal para não
 * destruir o valor diagnóstico da mensagem de erro.
 *
 * A ordem importa: e-mail primeiro (contém alfanuméricos/dígitos que casariam
 * com as regras seguintes), depois token (32+ alfanuméricos contíguos), por fim
 * sequências longas de dígitos (7+ — CPF, telefone, cartão, nº de conta).
 */

// foo.bar+tag@dominio.com → [email]
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Formatados.
// 123.456.789-00 → [cpf]
const CPF_RE = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g;
// 12.345.678/0001-90 → [cnpj]
const CNPJ_RE = /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g;
// (11) 98765-4321, +55 11 98765-4321, 11 98765-4321 → [phone]
const PHONE_RE = /(?:\+?55\s?)?(?:\(\d{2}\)\s?|\b\d{2}\s)9?\d{4}-?\d{4}\b/g;
// 32+ chars de hex/base64url contíguos → token/secret (reset token, segmento de JWT, etc.)
const TOKEN_RE = /\b[A-Za-z0-9_-]{32,}\b/g;
// 7+ dígitos seguidos → identificador/numero sensível
const LONG_DIGITS_RE = /\d{7,}/g;

export function scrubPii(input: string | undefined | null): string | undefined {
  if (!input) return input ?? undefined;
  return input
    .replace(EMAIL_RE, '[email]')
    .replace(CNPJ_RE, '[cnpj]')
    .replace(CPF_RE, '[cpf]')
    .replace(PHONE_RE, '[phone]')
    .replace(TOKEN_RE, '[token]')
    .replace(LONG_DIGITS_RE, '[number]');
}
