import { DISPOSABLE_DOMAINS_LIST } from './disposable-domains.data';

const DOMAINS: ReadonlySet<string> = new Set(
  DISPOSABLE_DOMAINS_LIST.split('\n'),
);

/** Se o e-mail é de um serviço de endereços temporários, ou de um subdomínio. */
export function isDisposableEmail(email: string): boolean {
  const labels = email.slice(email.lastIndexOf('@') + 1).split('.');
  return labels.some((_, i) => DOMAINS.has(labels.slice(i).join('.')));
}
