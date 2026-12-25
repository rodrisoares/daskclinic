import { photoUrl } from '@/lib/images/person-photo';
import type { AvatarColor, Clinic, ClinicColor, Person } from './session';
import type { PlatformRole, SessionClinic, SessionView } from './session-api';

const PERSON_COLORS: AvatarColor[] = [
  'rosa',
  'azul',
  'verde',
  'lilas',
  'laranja',
  'agua',
];
const TEAM_COLORS: AvatarColor[] = ['cinza', 'agua'];
const CLINIC_COLORS: ClinicColor[] = ['azul', 'verde', 'roxo'];

/** Uma cor da lista, sempre a mesma para o mesmo id. */
function colorOf<T>(id: string, colors: readonly T[]): T {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return colors[hash % colors.length];
}

export const personColor = (id: string): AvatarColor =>
  colorOf(id, PERSON_COLORS);

/** As palavras que têm letra ou número: um emoji ou um símbolo solto não conta. */
const wordsOf = (name: string): string[] =>
  name.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));

const initialOf = (word: string): string =>
  (/[\p{L}\p{N}]/u.exec(word)?.[0] ?? '').toUpperCase();

/** "Ana Lima" vira "AL": o primeiro e o último nome. */
export function initialsOf(name: string): string {
  const words = wordsOf(name);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return picked.map(initialOf).join('');
}

export const firstNameOf = (name: string): string =>
  name.trim().split(/\s+/)[0];

/** "Clínica Modelo Jardins" vira "MJ": a palavra "Clínica" só conta se sobrar um nome só. */
export function clinicInitials(name: string): string {
  const words = wordsOf(name);
  const own = words.filter((word) => !/^cl[ií]nica$/i.test(word));
  return (own.length > 1 ? own : words).slice(0, 2).map(initialOf).join('');
}

const TEAM_ROLES: Record<PlatformRole, string> = {
  SUPER_ADMIN: 'Super admin',
  ATTENDANT: 'Atendente',
};

/** O papel na clínica. O sistema não guarda o gênero de ninguém. */
export function roleOf({ role, isHolder }: SessionClinic): string {
  if (role === 'RECEPTION') return 'Recepção';
  if (role === 'PROFESSIONAL') return 'Profissional';
  return isHolder ? 'Dono(a) titular' : 'Dono(a)';
}

const PROFILES = {
  OWNER: 'owner',
  RECEPTION: 'reception',
  PROFESSIONAL: 'professional',
} as const;

const toClinic = (clinic: SessionClinic): Clinic => ({
  id: clinic.id,
  name: clinic.name,
  role: roleOf(clinic),
  initials: clinicInitials(clinic.name),
  color: colorOf(clinic.id, CLINIC_COLORS),
  timezone: clinic.timezone,
  lastAccessAt: clinic.lastAccessAt,
});

/** "na Clínica Modelo", mas "em Instituto Aurora": o nome pode ser de qualquer gênero. */
export const inClinic = (name: string): string =>
  /^cl[ií]nica\b/i.test(name) ? `na ${name}` : `em ${name}`;

/** "da Clínica Modelo", mas "de Instituto Aurora". */
export const ofClinic = (name: string): string =>
  /^cl[ií]nica\b/i.test(name) ? `da ${name}` : `de ${name}`;

/** "pela Clínica Modelo", mas "por Instituto Aurora". */
export const byClinic = (name: string): string =>
  /^cl[ií]nica\b/i.test(name) ? `pela ${name}` : `por ${name}`;

/** O artigo antes do nome: "a Clínica Modelo", mas "Instituto Aurora". */
export const clinicArticle = (name: string): string =>
  /^cl[ií]nica\b/i.test(name) ? 'a ' : '';

/** Começo de frase: "A Clínica Modelo", mas "Instituto Aurora". */
export const theClinic = (name: string): string =>
  /^cl[ií]nica\b/i.test(name) ? `A ${name}` : name;

/** "Ana, Bia e Carla". */
export const joinNames = (names: readonly string[]): string =>
  names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;

/** A clínica aberta, como a API a contou. */
export const activeClinicOf = (
  session: SessionView | null,
): SessionClinic | undefined =>
  session?.clinics.find(({ id }) => id === session.activeClinicId);

/** A pessoa das telas, a partir do que a API contou. */
export function toPerson(session: SessionView): Person {
  const { id, name, platformRole, photoVersion } = session.user;
  const base = {
    id,
    name,
    initials: initialsOf(name),
    photo: photoUrl(
      photoVersion ? { userId: id, version: photoVersion } : null,
    ),
    clinics: session.clinics.map(toClinic),
  };
  if (platformRole) {
    const role = TEAM_ROLES[platformRole];
    return {
      ...base,
      color: colorOf(id, TEAM_COLORS),
      profile: platformRole === 'SUPER_ADMIN' ? 'superAdmin' : 'supportAgent',
      role,
      accountLine: `${role} · equipe da DaskClinic`,
      entryLine: `${name} · ${role}`,
    };
  }
  const active =
    session.clinics.find((clinic) => clinic.id === session.activeClinicId) ??
    session.clinics[0];
  const role = roleOf(active);
  return {
    ...base,
    color: personColor(id),
    profile: PROFILES[active.role],
    role: active.alsoAttends ? 'Dono(a) · também atende' : role,
    accountLine: `${role} · ${active.name}`,
    entryLine:
      session.clinics.length === 1
        ? `${name} · ${role} ${inClinic(active.name)}`
        : name,
  };
}

/**
 * Quem fez algo, no meio de uma frase: "Ana Lima" ou "a equipe da DaskClinic",
 * que a API manda com a maiúscula do começo.
 */
export const inSentence = (name: string): string =>
  name.replace(/^A (?=equipe da DaskClinic$)/, 'a ');

/** O mesmo depois de "a": "a Ana Lima" ou "à equipe da DaskClinic". */
export const toWhom = (name: string): string =>
  inSentence(name) === name
    ? `a ${name}`
    : inSentence(name).replace('a ', 'à ');
