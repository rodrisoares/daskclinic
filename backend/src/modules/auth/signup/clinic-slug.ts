/** O tamanho sobra para o número de quem repete o nome. */
const MAX_LENGTH = 70;

/**
 * O nome no link é o primeiro pedaço do endereço, como as telas do sistema.
 * Estes ficam fora: os das telas que existem e os que podem vir a existir.
 */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'aceitar-termos',
  'app',
  'cadastro',
  'configurar-verificacao',
  'confirmar-email',
  'confirmar-novo-email',
  'contrato-de-tratamento-de-dados',
  'dev',
  'entrar',
  'escolher-clinica',
  'esqueci-a-senha',
  'nao-fui-eu',
  'passo-a-passo',
  'plataforma',
  'politica-de-privacidade',
  'redefinir-senha',
  'termos-de-uso',
  'trocar-senha',
  'verificacao',
  'admin',
  'agendar',
  'ajuda',
  'api',
  'assets',
  'convite',
  'daskclinic',
  'orcamento',
  'precos',
  'site',
  'sobre',
  'suporte',
  'www',
]);

/** "Clínica Modelo" vira "clinica-modelo". */
export function slugOf(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_LENGTH)
    .replace(/^-|-$/g, '');
  return slug || 'clinica';
}

/** O primeiro livre: o próprio nome ou, repetido, com um número. */
export function freeSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base) && !RESERVED_SLUGS.has(base)) return base;
  let number = 2;
  while (taken.has(`${base}-${number}`)) number += 1;
  return `${base}-${number}`;
}
