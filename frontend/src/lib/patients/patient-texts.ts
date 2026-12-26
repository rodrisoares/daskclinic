import { joinNames } from '@/lib/session/person';
import type {
  Allergy,
  Contraindication,
  Missing,
  Origin,
  PatientDuplicate,
  PatientRow,
  Relationship,
  Sex,
} from './patients-api';

export const ORIGIN_LABELS: Record<Origin, string> = {
  INSTAGRAM: 'Instagram',
  REFERRAL: 'Indicação',
  GOOGLE: 'Google',
  WALK_IN: 'Passagem',
  ONLINE_BOOKING: 'Agendamento online',
  OTHER: 'Outra',
};

/** As que a equipe escolhe, na ordem dos botões. */
export const CHOSEN_ORIGINS = [
  'INSTAGRAM',
  'REFERRAL',
  'GOOGLE',
  'WALK_IN',
  'OTHER',
] as const satisfies readonly Origin[];

export const SEX_LABELS: Record<Sex, string> = {
  FEMALE: 'Feminino',
  MALE: 'Masculino',
  OTHER: 'Outro',
};

export const RELATIONSHIP_LABELS: Record<Relationship, string> = {
  MOTHER: 'Mãe',
  FATHER: 'Pai',
  GRANDPARENT: 'Avó ou avô',
  LEGAL_GUARDIAN: 'Tutor legal',
  OTHER: 'Outro',
};

export const ALLERGY_LABELS: Record<Allergy, string> = {
  NONE_KNOWN: 'Nenhuma conhecida',
  LIDOCAINE: 'Lidocaína',
  LATEX: 'Látex',
  HYALURONIC_ACID: 'Ácido hialurônico',
  IODINE: 'Iodo',
  DIPYRONE: 'Dipirona',
};

export const CONTRAINDICATION_LABELS: Record<Contraindication, string> = {
  PREGNANT_OR_NURSING: 'Gestante ou amamentando',
  ANTICOAGULANT: 'Usa anticoagulante',
  AUTOIMMUNE: 'Doença autoimune',
  RECURRENT_HERPES: 'Herpes recorrente',
  PACEMAKER: 'Marca-passo',
  DIABETES: 'Diabetes',
  KELOID: 'Queloide',
};

export const MISSING_LABELS: Record<Missing, string> = {
  CPF: 'CPF',
  BIRTH_DATE: 'data de nascimento',
  GUARDIAN: 'dados do responsável legal',
};

export const NO_PROMOTIONS = 'Não quer promoções';
export const HIDDEN_HEALTH = 'Conteúdo clínico oculto no acesso de suporte.';

const MONTHS = [
  ...['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho'],
  ...['agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
];

export const monthName = (month: number): string => MONTHS[month - 1] ?? '';

/** Com a primeira letra maiúscula, para começo de etiqueta. */
export const capitalized = (text: string): string =>
  text.charAt(0).toUpperCase() + text.slice(1);

export const missingText = (missing: readonly Missing[]): string =>
  joinNames(missing.map((item) => MISSING_LABELS[item]));

export const ageText = (age: number): string =>
  age === 1 ? '1 ano' : `${age} anos`;

export const patientsText = (count: number): string =>
  count === 1 ? '1 paciente' : `${count} pacientes`;

/** "lidocaína, látex e esparadrapo". Vazio: nada a destacar. */
export function allergiesText(health: PatientRow['health']): string {
  if (!health) return '';
  const known = health.allergies.filter((item) => item !== 'NONE_KNOWN');
  return joinNames([
    ...known.map((item) => ALLERGY_LABELS[item].toLowerCase()),
    ...(health.otherAllergies ? [health.otherAllergies] : []),
  ]);
}

/** Por que dois cadastros podem ser da mesma pessoa. */
export const DUPLICATE_REASONS: Record<PatientDuplicate['reason'], string> = {
  PHONE: 'têm o mesmo celular',
  NAME_AND_BIRTH: 'têm o mesmo nome e a mesma data de nascimento',
};

export type ChipTone =
  'danger' | 'warning' | 'success' | 'neutral' | 'orange' | 'purple';

export interface PatientChip {
  id: string;
  text: string;
  tone: ChipTone;
}

/** As etiquetas do que a clínica precisa ver num paciente, sem a alergia. */
export function chipsOf(patient: PatientRow): PatientChip[] {
  const { missing, duplicates, isMinor, age, birthday, isActive } = patient;
  const chips: (PatientChip | false)[] = [
    !isActive && { id: 'inactive', text: 'Inativo', tone: 'neutral' },
    missing.length > 0 && {
      id: 'missing',
      text: 'Cadastro incompleto',
      tone: 'warning',
    },
    duplicates.length > 0 && {
      id: 'duplicate',
      text: 'Possível duplicado',
      tone: 'orange',
    },
    isMinor && {
      id: 'minor',
      text: `Menor · ${ageText(age ?? 0)}`,
      tone: 'purple',
    },
    birthday !== null && {
      id: 'birthday',
      text: `Aniversário ${birthday}`,
      tone: 'success',
    },
  ];
  return chips.filter((chip) => chip !== false);
}

const dayMonth = (iso: string, timeZone: string): string =>
  new Date(iso).toLocaleDateString('pt-BR', {
    ...{ day: '2-digit', month: '2-digit', timeZone },
  });

/** "Cadastro rápido por Fernanda Lopes em 04/12". */
export function entryText(
  { createdVia, createdBy, createdAt, origin }: PatientRow,
  timeZone: string,
): string {
  const kind =
    createdVia === 'QUICK'
      ? 'Cadastro rápido'
      : origin === 'ONLINE_BOOKING'
        ? 'Agendamento online'
        : 'Cadastro completo';
  const by = createdBy ? ` por ${createdBy}` : '';
  return `${kind}${by} em ${dayMonth(createdAt, timeZone)}`;
}

/** "Renata Dias (mãe)". */
export const guardianText = ({
  name,
  relationship,
}: NonNullable<PatientRow['guardian']>): string =>
  relationship === 'OTHER'
    ? name
    : `${name} (${RELATIONSHIP_LABELS[relationship].toLowerCase()})`;

/** A linha menor embaixo do nome: a família, a entrada ou a indicação. */
export function sublineOf(patient: PatientRow, timeZone: string): string {
  const { guardian, guardianOf, missing, createdVia, referredBy } = patient;
  if (guardian) return `Responsável: ${guardianText(guardian)}`;
  if (guardianOf.length > 0) return `Responsável por ${joinNames(guardianOf)}`;
  if (createdVia === 'QUICK' && missing.length > 0) {
    return entryText(patient, timeZone);
  }
  return referredBy ? `Indicação de ${referredBy.name}` : '';
}

/** "paciente desde mar/2024". */
export function sinceText(createdAt: string, timeZone: string): string {
  const [month, year] = new Date(createdAt)
    .toLocaleDateString('pt-BR', {
      month: 'numeric',
      year: 'numeric',
      timeZone,
    })
    .split('/');
  return `paciente desde ${monthName(Number(month)).slice(0, 3)}/${year}`;
}

/** As etiquetas, com a que o sistema põe em quem não quer promoções. */
export const tagNames = ({
  tags,
  noPromotions,
}: Pick<PatientRow, 'tags' | 'noPromotions'>): string[] => [
  ...tags.map(({ name }) => name),
  ...(noPromotions ? [NO_PROMOTIONS] : []),
];
