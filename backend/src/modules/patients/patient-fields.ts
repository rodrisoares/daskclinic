import type { PatientOrigin, PatientSex, Prisma } from '@prisma/client';
import { fieldError } from '../../common/errors/field-error';
import { dateOf, dayOf } from './patient-dates';
import {
  ALLERGIES,
  CONTRAINDICATIONS,
  FIRST_BIRTH_DATE,
} from './patient-options';
import { BIRTH_DATE_MESSAGE, type PatientFieldsDto } from './patients.dto';

/** O que a pessoa grava no cadastro, fora as etiquetas e o responsável. */
export const PATIENT_FIELDS = {
  ...{ name: true, phone: true, cpf: true, birthDate: true, sex: true },
  ...{ email: true, zipCode: true, address: true, origin: true },
  ...{ referredByPatientId: true, referredByName: true },
  ...{ allergies: true, otherAllergies: true, contraindications: true },
  notes: true,
} as const;
type Stored = Prisma.PatientGetPayload<{ select: typeof PATIENT_FIELDS }>;
export type PatientField = keyof typeof PATIENT_FIELDS;

export interface PatientFields {
  name: string;
  phone: string | null;
  cpf: string | null;
  /** `aaaa-mm-dd`. */
  birthDate: string | null;
  sex: PatientSex | null;
  email: string | null;
  zipCode: string | null;
  address: string | null;
  origin: PatientOrigin | null;
  referredByPatientId: string | null;
  referredByName: string | null;
  allergies: string[];
  otherAllergies: string | null;
  contraindications: string[];
  notes: string | null;
}

const NAMES = Object.keys(PATIENT_FIELDS) as PatientField[];
const EMPTY: PatientFields = {
  ...{ name: '', phone: null, cpf: null, birthDate: null, sex: null },
  ...{ email: null, zipCode: null, address: null, origin: null },
  ...{ referredByPatientId: null, referredByName: null },
  ...{ allergies: [], otherAllergies: null, contraindications: [] },
  notes: null,
};

/** Os campos que o acesso de suporte não vê nem grava. */
export const HEALTH_FIELDS = [
  ...(['allergies', 'otherAllergies', 'contraindications'] as const),
] as const;

export const fieldsOf = (row: Stored): PatientFields => ({
  ...(Object.fromEntries(
    NAMES.map((name) => [name, row[name]]),
  ) as unknown as PatientFields),
  birthDate: dayOf(row.birthDate),
});

/** Sem repetidos, e sempre na mesma ordem. */
const ordered = (options: readonly string[], chosen: string[] | null) =>
  options.filter((option) => chosen?.includes(option));

/**
 * O cadastro como fica depois da gravação, já conferido no que depende de mais
 * de um campo. Sem o `current`, é um cadastro novo.
 */
export function nextFields(
  body: PatientFieldsDto,
  current: PatientFields | null,
  today: string,
): PatientFields {
  const base = current ?? EMPTY;
  const next = Object.fromEntries(
    NAMES.map((name) => [
      name,
      body[name] === undefined ? base[name] : body[name],
    ]),
  ) as unknown as PatientFields;
  next.contraindications = ordered(CONTRAINDICATIONS, next.contraindications);
  next.allergies = ordered(ALLERGIES, next.allergies);
  if (
    next.birthDate !== null &&
    (next.birthDate < FIRST_BIRTH_DATE || next.birthDate > today)
  ) {
    throw fieldError('birthDate', BIRTH_DATE_MESSAGE);
  }
  if (next.origin === 'ONLINE_BOOKING' && base.origin !== 'ONLINE_BOOKING') {
    throw fieldError(
      'origin',
      '"Agendamento online" é só para quem se cadastra pelo link.',
    );
  }
  settleReferral(body, next);
  settleAllergies(body, next);
  return next;
}

/** Um paciente ou um nome, e só na indicação. O que veio agora vale mais. */
function settleReferral(body: PatientFieldsDto, next: PatientFields): void {
  const { referredByPatientId, referredByName } = body;
  if (referredByPatientId && referredByName) {
    throw fieldError(
      'referredByName',
      'Escolha um paciente ou digite um nome.',
    );
  }
  if (next.origin !== 'REFERRAL') {
    if (referredByPatientId || referredByName) {
      throw fieldError(
        referredByPatientId ? 'referredByPatientId' : 'referredByName',
        'Só a origem "Indicação" tem quem indicou.',
      );
    }
    next.referredByPatientId = null;
    next.referredByName = null;
  }
  if (referredByPatientId) next.referredByName = null;
  if (referredByName) next.referredByPatientId = null;
}

/** "Nenhuma conhecida" exclui as outras. O que veio agora vale mais. */
function settleAllergies(body: PatientFieldsDto, next: PatientFields): void {
  if (!next.allergies.includes('NONE_KNOWN')) return;
  if (next.allergies.length > 1 || (body.allergies && body.otherAllergies)) {
    throw fieldError(
      'allergies',
      'Desmarque "Nenhuma conhecida" para informar uma alergia.',
    );
  }
  if (body.allergies) next.otherAllergies = null;
  else if (next.otherAllergies) next.allergies = [];
}

export const changedFields = (
  before: PatientFields,
  after: PatientFields,
): PatientField[] =>
  NAMES.filter(
    (name) => JSON.stringify(before[name]) !== JSON.stringify(after[name]),
  );

export const filledFields = (fields: PatientFields): PatientField[] =>
  changedFields(EMPTY, fields);

/** As colunas destes campos. */
export const columnsOf = (
  fields: PatientFields,
  names: readonly PatientField[] = NAMES,
): Partial<Stored> =>
  Object.fromEntries(
    names.map((name) => [
      name,
      name === 'birthDate' ? dateOf(fields.birthDate) : fields[name],
    ]),
  );

/** Quem indicou: o nome digitado, ou só o id, para o nome não ficar em dobro. */
const referral = (fields: PatientFields) =>
  fields.referredByPatientId
    ? { patientId: fields.referredByPatientId }
    : fields.referredByName;

/**
 * O antes e o depois para a auditoria. A origem não é dado pessoal. O resto só
 * vai para o que a anonimização troca.
 */
export function auditedChanges(
  names: readonly PatientField[],
  from: PatientFields | null,
  to: PatientFields,
): {
  changes: Prisma.InputJsonObject;
  personalChanges: Prisma.InputJsonObject;
} {
  const before = from ?? EMPTY;
  const isReferral = (name: PatientField) => name.startsWith('referredBy');
  const personal = names.filter(
    (name) => name !== 'origin' && !isReferral(name),
  );
  return {
    changes: names.includes('origin')
      ? { origin: { from: before.origin, to: to.origin } }
      : {},
    personalChanges: {
      ...Object.fromEntries(
        personal.map((name) => [
          name,
          { from: from && before[name], to: to[name] },
        ]),
      ),
      ...(names.some(isReferral) && {
        referredBy: { from: referral(before), to: referral(to) },
      }),
    },
  };
}
