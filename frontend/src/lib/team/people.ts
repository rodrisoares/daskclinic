import { HIDDEN_PRICES_TEXT } from '@/lib/support/support-texts';
import { formatDate, formatMoney } from '@/lib/format/format';
import { clockTime, dayOf } from '@/lib/notifications/notification-times';
import { deviceText } from '@/lib/session/device-text';
import type { ClinicRole } from '@/lib/session/session-api';
import type { TeamInvite, TeamMember, TeamSeats, TeamView } from './team-api';

export type Situation = 'active' | 'pending' | 'expired' | 'disabled';

/** Alguém da lista: quem já está na equipe ou quem foi convidado. */
export type TeamPerson = {
  id: string;
  name: string;
  email: string;
  role: ClinicRole;
  isHolder: boolean;
  alsoAttends: boolean;
  takesSeat: boolean;
  situation: Situation;
  member: TeamMember | null;
  invite: TeamInvite | null;
};

const ofMember = (member: TeamMember): TeamPerson => ({
  ...{ id: member.id, name: member.name, email: member.email },
  ...{ role: member.role, isHolder: member.isHolder },
  ...{ alsoAttends: member.alsoAttends, takesSeat: member.takesSeat },
  situation: member.isActive ? 'active' : 'disabled',
  member,
  invite: null,
});

const ofInvite = (invite: TeamInvite): TeamPerson => ({
  ...{ id: invite.id, name: invite.name, email: invite.email },
  ...{ role: invite.role, isHolder: false },
  ...{ alsoAttends: invite.alsoAttends, takesSeat: invite.takesSeat },
  situation: invite.isExpired ? 'expired' : 'pending',
  member: null,
  invite,
});

const ROLE_ORDER: ClinicRole[] = ['OWNER', 'PROFESSIONAL', 'RECEPTION'];

/** Todos, por papel, com os desativados no fim. */
export function peopleOf({ members, invites }: TeamView): TeamPerson[] {
  const people = [...members.map(ofMember), ...invites.map(ofInvite)];
  const place = ({ role, situation }: TeamPerson) =>
    situation === 'disabled' ? ROLE_ORDER.length : ROLE_ORDER.indexOf(role);
  return people.sort((a, b) => place(a) - place(b));
}

export const ROLE_NAMES: Record<ClinicRole, string> = {
  OWNER: 'Dono(a)',
  PROFESSIONAL: 'Profissional',
  RECEPTION: 'Recepção',
};

/** O papel no meio de uma frase: "agora é da recepção". */
export const ROLE_IN_TEXT: Record<ClinicRole, string> = {
  OWNER: 'dono(a)',
  PROFESSIONAL: 'profissional',
  RECEPTION: 'da recepção',
};

export const roleText = ({ role, isHolder }: TeamPerson) =>
  ROLE_NAMES[role] + (isHolder ? ' titular' : '');

export const SITUATION_NAMES: Record<Situation, string> = {
  active: 'Ativa',
  pending: 'Convite pendente',
  expired: 'Convite vencido',
  disabled: 'Desativada',
};

/** O papel que tem agenda e ocupa vaga, esteja a pessoa ativa ou não. */
export const attends = (role: ClinicRole, alsoAttends: boolean) =>
  role === 'PROFESSIONAL' || (role === 'OWNER' && alsoAttends);

export const freeSeats = ({ total, used }: TeamSeats) =>
  Math.max(0, total - used);

/** A ação da janela precisa de uma vaga, e não há nenhuma livre. */
export const lacksSeat = (needsSeat: boolean, seats: TeamSeats) =>
  needsSeat && freeSeats(seats) === 0;

/** "15/12/2026", no fuso da clínica. */
export const dateText = (at: string, timeZone: string) =>
  formatDate(dayOf(clockTime(at, timeZone)));

/** "09/12, 09:20", com o ano só quando não é deste. */
function shortDateTime(at: string, now: number, timeZone: string): string {
  const clock = clockTime(at, timeZone);
  const today = clockTime(now, timeZone);
  const day = formatDate(dayOf(clock));
  const sameYear = clock.slice(0, 4) === today.slice(0, 4);
  return `${sameYear ? day.slice(0, 5) : day}, ${clock.slice(11)}`;
}

/** Só o dia e o mês: "15/12". */
export const shortDay = (at: string, timeZone: string) =>
  dateText(at, timeZone).slice(0, 5);

/** "Hoje, 09:08 · Chrome no Windows", ou por que a pessoa ainda não entrou. */
export function lastAccessText(
  { lastAccess, tempPassword }: TeamMember,
  now: number,
  timeZone: string,
): string {
  if (tempPassword) {
    const { expiresAt } = tempPassword;
    if (!expiresAt) return 'Ainda não entrou';
    const when = shortDateTime(expiresAt, now, timeZone);
    return Date.parse(expiresAt) > now
      ? `Ainda não entrou · senha vale até ${when}`
      : `Ainda não entrou · a senha venceu em ${when}`;
  }
  if (!lastAccess) return 'Ainda não entrou';
  const clock = clockTime(lastAccess.at, timeZone);
  const day = dayOf(clock);
  const time = clock.slice(11);
  const isDay = (at: number) => dayOf(clockTime(at, timeZone)) === day;
  const when = isDay(now)
    ? `Hoje, ${time}`
    : isDay(now - 24 * 60 * 60_000)
      ? `Ontem, ${time}`
      : shortDateTime(lastAccess.at, now, timeZone);
  const { browser, os } = lastAccess;
  return browser || os ? `${when} · ${deviceText(lastAccess)}` : when;
}

/** "Desativada em 01/12/2026 por Ana Lima" */
export function deactivatedText(
  { deactivated }: TeamMember,
  timeZone: string,
): string {
  if (!deactivated) return 'Desativada';
  const { at, byName } = deactivated;
  return `Desativada em ${dateText(at, timeZone)}${byName ? ` por ${byName}` : ''}`;
}

/** "Enviado em 08/12/2026 · vale até 15/12/2026" */
export function inviteText(
  { sentAt, expiresAt, isExpired }: TeamInvite,
  timeZone: string,
): string {
  return `Enviado em ${dateText(sentAt, timeZone)} · ${isExpired ? 'venceu em' : 'vale até'} ${dateText(expiresAt, timeZone)}`;
}

/** O que muda no valor com uma vaga a mais. */
export function seatPreview({
  monthlyCents,
  nextMonthlyCents,
  isTrial,
}: TeamSeats): string {
  if (monthlyCents === null || nextMonthlyCents === null) {
    return HIDDEN_PRICES_TEXT;
  }
  const change = `plano passa de ${formatMoney(monthlyCents)} para ${formatMoney(nextMonthlyCents)} por mês.`;
  return isTrial
    ? `Durante o teste, você não paga nada. Depois dele, o ${change}`
    : `O ${change} Uma vaga criada no meio do ciclo é cobrada pelo mês inteiro.`;
}
