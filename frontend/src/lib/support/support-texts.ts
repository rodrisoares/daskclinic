import { personRole } from '@/lib/platform/clinic-people';
import { joinNames } from '@/lib/session/person';
import type { ViewedPerson } from './support-api';

/** O aviso ao clicar num botão que grava, sem as alterações liberadas. */
export const READ_ONLY_TEXT =
  'Só leitura: libere as alterações na faixa do topo para fazer isso.';
/** Numa clínica bloqueada, nem o suporte altera. */
export const BLOCKED_TEXT =
  'Só leitura: a clínica está bloqueada, e nem o suporte altera nada.';
/** O que nem com as alterações liberadas se faz. */
export const CLOSED_TEXT = 'Isto fica sempre fechado no acesso de suporte.';
export const SECRETS_CLOSED_TEXT =
  'Senha, 2FA, exportação e anonimização ficam sempre fechadas no acesso de suporte.';
/** Para o atendente, no lugar dos preços. */
export const HIDDEN_PRICES_TEXT = 'Os valores ficam com o super admin.';

/** "Ana Lima (Dono(a) titular)" */
export const viewedText = (person: ViewedPerson): string =>
  `${person.name} (${personRole(person)})`;

/** Os minutos que faltam, contando o que já começou. */
export const minutesLeft = (seconds: number): number =>
  Math.max(0, Math.ceil(seconds / 60));

/** "12 min restantes" */
export const leftText = (seconds: number): string => {
  const minutes = minutesLeft(seconds);
  return `${minutes} min ${minutes === 1 ? 'restante' : 'restantes'}`;
};

/** "4:52" */
export const clockText = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

const plural = (count: number, one: string) =>
  `${count} ${one}${count === 1 ? '' : 's'}`;

/** "4 minutos e 52 segundos", para o leitor de tela. */
export const spokenTime = (seconds: number): string =>
  `${plural(Math.floor(seconds / 60), 'minuto')} e ${plural(seconds % 60, 'segundo')}`;

/** "12 min", como no aviso do fim. */
export const lastedText = (minutes: number): string =>
  minutes < 1 ? 'menos de 1 min' : `${minutes} min`;

/** Os minutos inteiros mais perto, como a API conta. */
export const wholeMinutes = (seconds: number): number =>
  Math.round(seconds / 60);

/**
 * Quem recebe o aviso no sino, no começo de uma frase: "Os donos, Ana Lima e
 * Paulo Andrade, e Fernanda Lopes, recebem".
 */
export function receivers(
  owners: readonly string[],
  viewed: { name: string; isOwner: boolean },
): string {
  if (owners.length > 1) {
    const rest = viewed.isOwner ? '' : `, e ${viewed.name}`;
    return `Os donos, ${joinNames(owners)}${rest}, recebem`;
  }
  const people = viewed.isOwner ? [viewed.name] : [...owners, viewed.name];
  return `${joinNames(people)} ${people.length > 1 ? 'recebem' : 'recebe'}`;
}

/** Com um ponto só no fim, mesmo que o motivo já tenha o dele. */
export const withPeriod = (text: string): string =>
  /[.!?…]$/.test(text) ? text : `${text}.`;
