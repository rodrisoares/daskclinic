import type { ClinicRole } from '@/lib/session/session-api';
import { ROLE_NAMES } from '@/lib/team/people';
import type { ClinicDetail, ClinicInvite, ClinicMember } from './clinics-api';

/** Alguém da equipe da clínica: quem já entrou ou quem foi convidado. */
export interface ClinicPerson {
  id: string;
  name: string;
  email: string;
  role: ClinicRole;
  isHolder: boolean;
  alsoAttends: boolean;
  takesSeat: boolean;
  situation: 'active' | 'pending' | 'expired' | 'disabled';
  member: ClinicMember | null;
  invite: ClinicInvite | null;
}

const ROLE_ORDER: ClinicRole[] = ['OWNER', 'PROFESSIONAL', 'RECEPTION'];
const SITUATION_ORDER: ClinicPerson['situation'][] = [
  'active',
  'pending',
  'expired',
  'disabled',
];

/** Os ativos por papel, depois os convites e, no fim, os desativados. */
export function clinicPeople({
  members,
  invites,
}: Pick<ClinicDetail, 'members' | 'invites'>): ClinicPerson[] {
  const people: ClinicPerson[] = [
    ...members.map((member) => ({
      ...member,
      situation: member.isActive ? ('active' as const) : ('disabled' as const),
      member,
      invite: null,
    })),
    ...invites.map((invite) => ({
      ...invite,
      isHolder: false,
      situation: invite.isExpired ? ('expired' as const) : ('pending' as const),
      member: null,
      invite,
    })),
  ];
  const place = ({ situation, role }: ClinicPerson) =>
    SITUATION_ORDER.indexOf(situation) * ROLE_ORDER.length +
    ROLE_ORDER.indexOf(role);
  return people.sort((a, b) => place(a) - place(b));
}

export const personRole = ({
  role,
  isHolder,
  alsoAttends,
}: Pick<ClinicPerson, 'role' | 'isHolder'> & {
  alsoAttends?: boolean;
}): string =>
  ROLE_NAMES[role] +
  (isHolder ? ' titular' : '') +
  (role === 'OWNER' && alsoAttends ? ' · também atende' : '');

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

/** "9 pessoas: 6 ativas, 2 convites e 1 desativada." */
export function peopleSummary(people: ClinicPerson[]): string {
  const count = (...which: ClinicPerson['situation'][]) =>
    people.filter(({ situation }) => which.includes(situation)).length;
  const parts = [
    [count('active'), 'ativa', 'ativas'],
    [count('pending', 'expired'), 'convite', 'convites'],
    [count('disabled'), 'desativada', 'desativadas'],
  ] as const;
  const shown = parts
    .filter(([many]) => many > 0)
    .map(([many, one, more]) => plural(many, one, more));
  const last = shown.pop() ?? '';
  const list = shown.length > 0 ? `${shown.join(', ')} e ${last}` : last;
  return `${plural(people.length, 'pessoa', 'pessoas')}${list && `: ${list}`}.`;
}
