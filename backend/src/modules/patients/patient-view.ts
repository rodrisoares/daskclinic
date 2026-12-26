import type {
  GuardianRelationship,
  PatientCreation,
  PatientOrigin,
  PatientSex,
  Prisma,
  PromotionsRequest,
} from '@prisma/client';
import { byName } from '../../common/utils/by-name';
import type { AuthSession } from '../auth/auth-types';
import { reaches } from '../permissions/permissions';
import { activeMembership } from '../team/team-access';
import { GUARDIAN } from './guardians';
import { ageOf, dayOf, isMinorOn, monthOf, todayIn } from './patient-dates';
import { PATIENT_FIELDS } from './patient-fields';
import type { Allergy, Contraindication } from './patient-options';
import {
  type Duplicate,
  duplicatesOf,
  type DuplicatesSummary,
  type PatientCounts,
  type Scope,
} from './patient-queries';

export type Missing = 'CPF' | 'BIRTH_DATE' | 'GUARDIAN';

export interface TagRef {
  id: string;
  name: string;
}
export interface Tag extends TagRef {
  /** Quantos pacientes a têm, com os inativos. */
  patients: number;
}

export interface PatientRow {
  id: string;
  name: string;
  /** O próprio. */
  phone: string | null;
  /** No menor sem celular próprio, o do responsável. */
  contactPhone: string | null;
  cpf: string | null;
  /** `aaaa-mm-dd`. */
  birthDate: string | null;
  age: number | null;
  origin: PatientOrigin | null;
  referredBy: { patientId: string | null; name: string } | null;
  tags: TagRef[];
  noPromotions: boolean;
  isActive: boolean;
  /** Vazio: o cadastro está completo. */
  missing: Missing[];
  isMinor: boolean;
  guardian: {
    name: string;
    relationship: GuardianRelationship;
    patientId: string | null;
  } | null;
  /** Os menores ativos de quem é responsável. */
  guardianOf: string[];
  /** `DD/MM`, só de quem está nos aniversariantes deste mês. */
  birthday: string | null;
  duplicates: Duplicate[];
  /** `null`: oculto no acesso de suporte. */
  health: { allergies: Allergy[]; otherAllergies: string | null } | null;
  createdAt: Date;
  createdVia: PatientCreation;
  /** `null`: foi pelo sistema ou pelo acesso de suporte. */
  createdBy: string | null;
}

export interface PatientView extends Omit<PatientRow, 'guardian' | 'health'> {
  sex: PatientSex | null;
  email: string | null;
  zipCode: string | null;
  address: string | null;
  notes: string | null;
  guardian: (PatientRow['guardian'] & { cpf: string; phone: string }) | null;
  health:
    (PatientRow['health'] & { contraindications: Contraindication[] }) | null;
  /** `null`: recebe promoções. */
  promotions: {
    at: Date;
    by: string | null;
    via: PromotionsRequest | null;
  } | null;
  /** A última mudança das observações. `null` para quem só consulta. */
  notesEdited: { at: Date; by: string | null } | null;
  /** Quem veio por indicação dela, do mais novo para o mais antigo. */
  referrals: Referral[];
}

export interface Referral {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: Date;
}

export interface PatientsList {
  summary: PatientCounts & {
    /** `null` para quem não junta cadastros. */
    duplicates: DuplicatesSummary | null;
  };
  /** O mês dos aniversariantes, de 1 a 12. */
  month: number;
  tags: Tag[];
  page: number;
  pageSize: number;
  total: number;
  patients: PatientRow[];
}

export interface PatientSuggestion {
  id: string;
  name: string;
  contactPhone: string | null;
  cpf: string | null;
  age: number | null;
  isActive: boolean;
}

export const WHOLE_PATIENT = {
  ...{ id: true, ...PATIENT_FIELDS, noPromotions: true, isActive: true },
  ...{ noPromotionsAt: true, createdAt: true, createdVia: true },
  referredBy: { select: { name: true } },
  noPromotionsVia: true,
  noPromotionsBy: { select: { name: true } },
  notesEditedAt: true,
  notesEditedBy: { select: { name: true } },
  createdBy: { select: { name: true } },
  tags: { select: { tag: { select: { id: true, name: true } } } },
  guardians: { where: { endedAt: null }, select: GUARDIAN },
  wards: {
    where: { endedAt: null, patient: { isActive: true } },
    select: { patient: { select: { name: true, birthDate: true } } },
  },
} as const satisfies Prisma.PatientSelect;
type Row = Prisma.PatientGetPayload<{ select: typeof WHOLE_PATIENT }>;

export const scopeOf = (auth: AuthSession): Scope => {
  const { clinic } = activeMembership(auth);
  return { clinicId: clinic.id, today: todayIn(clinic.timezone) };
};

const name = (item: { name: string }) => item.name;

/** O que a lista e o cadastro têm em comum. */
function common(row: Row, today: string, duplicates: Duplicate[]) {
  const birthDate = dayOf(row.birthDate);
  const isMinor = isMinorOn(birthDate, today);
  // Aos 18 anos, o responsável só continua no histórico.
  const guardian = (isMinor && row.guardians[0]) || null;
  const missing: Missing[] = [];
  if (row.cpf === null) missing.push('CPF');
  if (birthDate === null) missing.push('BIRTH_DATE');
  if (isMinor && !guardian) missing.push('GUARDIAN');
  const isBirthday =
    row.isActive &&
    !row.noPromotions &&
    birthDate !== null &&
    monthOf(birthDate) === monthOf(today);
  const referrer = row.referredBy?.name ?? row.referredByName;
  return {
    guardian,
    base: {
      ...{ id: row.id, name: row.name, phone: row.phone },
      contactPhone: row.phone ?? guardian?.phone ?? null,
      ...{ cpf: row.cpf, birthDate },
      age: ageOf(birthDate, today),
      origin: row.origin,
      referredBy: referrer
        ? { patientId: row.referredByPatientId, name: referrer }
        : null,
      tags: row.tags.map(({ tag }) => tag).sort(byName(name)),
      ...{ noPromotions: row.noPromotions, isActive: row.isActive },
      ...{ missing, isMinor },
      guardianOf: row.wards
        .filter(({ patient }) => isMinorOn(dayOf(patient.birthDate), today))
        .map(({ patient }) => patient.name)
        .sort(byName((ward) => ward)),
      birthday: isBirthday
        ? `${birthDate.slice(8)}/${birthDate.slice(5, 7)}`
        : null,
      duplicates,
      ...{ createdAt: row.createdAt, createdVia: row.createdVia },
      createdBy: row.createdBy?.name ?? null,
    } as const,
  };
}

const healthOf = ({ allergies, otherAllergies }: Row) => ({
  allergies: allergies as Allergy[],
  otherAllergies,
});

/** Os pacientes destes ids, na mesma ordem, como a lista os mostra. */
export async function patientRows(
  tx: Prisma.TransactionClient,
  auth: AuthSession,
  ids: string[],
): Promise<PatientRow[]> {
  const scope = scopeOf(auth);
  const { clinicId, today } = scope;
  const rows = await tx.patient.findMany({
    where: { clinicId, id: { in: ids } },
    select: WHOLE_PATIENT,
  });
  const duplicates = await duplicatesOf(tx, scope, ids);
  return rows
    .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
    .map((row) => {
      const { guardian, base } = common(
        ...([row, today, duplicates.get(row.id) ?? []] as const),
      );
      return {
        ...base,
        guardian: guardian && {
          ...{ name: guardian.name, relationship: guardian.relationship },
          patientId: guardian.guardianPatientId,
        },
        health: auth.support ? null : healthOf(row),
      };
    });
}

/** O cadastro inteiro, ou `null` se ele não é desta clínica. */
export async function patientView(
  tx: Prisma.TransactionClient,
  auth: AuthSession,
  id: string,
): Promise<PatientView | null> {
  const scope = scopeOf(auth);
  const row = await tx.patient.findFirst({
    where: { id, clinicId: scope.clinicId },
    select: WHOLE_PATIENT,
  });
  if (!row) return null;
  const duplicates = (await duplicatesOf(tx, scope, [id])).get(id) ?? [];
  const { guardian, base } = common(row, scope.today, duplicates);
  const referrals = await tx.patient.findMany({
    where: { clinicId: scope.clinicId, referredByPatientId: id },
    orderBy: [{ createdAt: 'desc' }, { number: 'desc' }],
    select: { id: true, name: true, isActive: true, createdAt: true },
  });
  const canEdit =
    auth.permissions !== null &&
    reaches(auth.permissions['patients.edit'], 'ALL');
  return {
    ...base,
    ...{ sex: row.sex, email: row.email, zipCode: row.zipCode },
    ...{ address: row.address, notes: row.notes },
    guardian: guardian && {
      ...{ name: guardian.name, cpf: guardian.cpf, phone: guardian.phone },
      relationship: guardian.relationship,
      patientId: guardian.guardianPatientId,
    },
    health: auth.support
      ? null
      : {
          ...healthOf(row),
          contraindications: row.contraindications as Contraindication[],
        },
    promotions: row.noPromotionsAt && {
      at: row.noPromotionsAt,
      by: row.noPromotionsBy?.name ?? null,
      via: row.noPromotionsVia,
    },
    notesEdited:
      canEdit && row.notesEditedAt
        ? { at: row.notesEditedAt, by: row.notesEditedBy?.name ?? null }
        : null,
    referrals: referrals.map(({ id, name, isActive, createdAt }) => ({
      ...{ id, name, isActive, createdAt },
    })),
  };
}
