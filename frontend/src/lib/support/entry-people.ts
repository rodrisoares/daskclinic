import { activityText } from '@/lib/platform/clinic-texts';
import { clinicPeople } from '@/lib/platform/clinic-people';
import type { ClinicPerson } from '@/lib/platform/clinic-people';
import type { ClinicDetail } from '@/lib/platform/clinics-api';
import { shortPlatformDate } from '@/lib/platform/platform-days';

/** Alguém da equipe, com o motivo de não poder ser escolhido, se houver. */
export interface EntryPerson extends ClinicPerson {
  /** Vazio: dá para ver como ela. */
  blockedBecause: string;
  lastAccess: string;
}

function reasonOf(
  { situation, member, invite }: ClinicPerson,
  now: number,
): string {
  if (invite) {
    const until = shortPlatformDate(invite.expiresAt, now);
    return situation === 'expired'
      ? `Convite vencido em ${until}: nunca entrou.`
      : `Convite pendente até ${until}: ainda não criou a conta.`;
  }
  if (situation === 'disabled') {
    return member?.deactivatedAt
      ? `Desativada em ${shortPlatformDate(member.deactivatedAt, now)}.`
      : 'Desativada.';
  }
  return member?.canBeViewed ? '' : 'É da equipe da DaskClinic.';
}

const lastAccessOf = ({ member }: ClinicPerson, now: number): string =>
  member?.lastAccessAt
    ? activityText(member.lastAccessAt, now)
    : 'ainda não entrou';

/** A equipe para a escolha, com quem pode ser visto primeiro. */
export function entryPeople(clinic: ClinicDetail, now: number): EntryPerson[] {
  const people = clinicPeople(clinic).map((person) => ({
    ...person,
    blockedBecause: reasonOf(person, now),
    lastAccess: lastAccessOf(person, now),
  }));
  return [
    ...people.filter(({ blockedBecause }) => !blockedBecause),
    ...people.filter(({ blockedBecause }) => blockedBecause),
  ];
}

/** Os donos ativos, que recebem os avisos. */
export const activeOwners = ({ members }: ClinicDetail) =>
  members.filter(({ role, isActive }) => role === 'OWNER' && isActive);
