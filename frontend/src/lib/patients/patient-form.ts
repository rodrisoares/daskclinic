import { z } from 'zod';
import { isCpf } from '@/lib/format/documents';
import { formatDate, onlyDigits, parseDate } from '@/lib/format/format';
import { applyMask, removeMask } from '@/lib/format/masks';
import type {
  Allergy,
  Contraindication,
  Origin,
  PatientChanges,
  PatientFields,
  PatientView,
  Relationship,
  Sex,
} from './patients-api';

export const LIMITS = {
  name: 120,
  otherAllergies: 300,
  address: 200,
  notes: 2000,
  tagName: 30,
  tags: 50,
  tagsPerPatient: 10,
} as const;

const OLDEST_BIRTH = '1900-01-01';
export const ADULT_AGE = 18;

/** O cadastro de quem é responsável e também é paciente. */
interface GuardianLink {
  id: string;
  name: string;
  cpf: string | null;
  phone: string | null;
}

/** O que está nos campos, com as máscaras. */
export interface PatientValues {
  name: string;
  phone: string;
  cpf: string;
  birthDate: string;
  sex: Sex | '';
  guardian: {
    name: string;
    relationship: Relationship | '';
    cpf: string;
    phone: string;
    link: GuardianLink | null;
  };
  allergies: Allergy[];
  otherAllergies: string;
  contraindications: Contraindication[];
  email: string;
  zipCode: string;
  address: string;
  origin: Origin | '';
  /** Quem indicou: um paciente, ou o nome de outra pessoa. */
  referrer: { id: string; name: string } | null;
  isOtherReferrer: boolean;
  referredByName: string;
  tagIds: string[];
  noPromotions: boolean;
  confirmedPromotions: boolean;
  notes: string;
}

const NO_GUARDIAN: PatientValues['guardian'] = {
  ...{ name: '', relationship: '', cpf: '', phone: '', link: null },
};

export const EMPTY_PATIENT: PatientValues = {
  ...{ name: '', phone: '', cpf: '', birthDate: '', sex: '' },
  guardian: NO_GUARDIAN,
  ...{ allergies: [], otherAllergies: '', contraindications: [] },
  ...{ email: '', zipCode: '', address: '', origin: '', referrer: null },
  ...{ isOtherReferrer: false, referredByName: '', tagIds: [] },
  ...{ noPromotions: false, confirmedPromotions: false, notes: '' },
};

/** Os campos com o que está salvo. */
export function valuesOf(patient: PatientView): PatientValues {
  const { guardian, health, referredBy } = patient;
  const masked = (mask: 'phone' | 'cpf' | 'cep', value: string | null) =>
    value ? applyMask(mask, value) : '';
  return {
    name: patient.name,
    phone: masked('phone', patient.phone),
    cpf: masked('cpf', patient.cpf),
    birthDate: patient.birthDate ? formatDate(patient.birthDate) : '',
    sex: patient.sex ?? '',
    guardian: guardian
      ? {
          name: guardian.name,
          relationship: guardian.relationship,
          cpf: masked('cpf', guardian.cpf),
          phone: masked('phone', guardian.phone),
          link: guardian.patientId
            ? { ...guardian, id: guardian.patientId }
            : null,
        }
      : NO_GUARDIAN,
    allergies: health?.allergies ?? [],
    otherAllergies: health?.otherAllergies ?? '',
    contraindications: health?.contraindications ?? [],
    email: patient.email ?? '',
    zipCode: masked('cep', patient.zipCode),
    address: patient.address ?? '',
    origin: patient.origin ?? '',
    referrer: referredBy?.patientId
      ? { id: referredBy.patientId, name: referredBy.name }
      : null,
    isOtherReferrer: referredBy !== null && !referredBy.patientId,
    referredByName: referredBy && !referredBy.patientId ? referredBy.name : '',
    tagIds: patient.tags.map(({ id }) => id),
    noPromotions: patient.noPromotions,
    confirmedPromotions: false,
    notes: patient.notes ?? '',
  };
}

/** A idade num dia, com as duas datas em "aaaa-mm-dd". */
export function ageOn(birthDate: string, today: string): number {
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return today.slice(5) < birthDate.slice(5) ? years - 1 : years;
}

/** A data digitada, se ela existe e pode ser de alguém vivo. */
export function readBirthDate(text: string, today: string): string | null {
  const iso = parseDate(text);
  return iso && iso >= OLDEST_BIRTH && iso <= today ? iso : null;
}

/** A idade de quem está sendo cadastrado. `null` sem uma data que valha. */
export function typedAge(birthDate: string, today: string): number | null {
  const iso = readBirthDate(birthDate, today);
  return iso === null ? null : ageOn(iso, today);
}

export const isMinorAge = (age: number | null): boolean =>
  age !== null && age < ADULT_AGE;

/** Um celular inteiro, com o DDD. */
export function readPhone(text: string): string | null {
  const digits = removeMask('phone', text);
  return /^[1-9]{2}9\d{8}$/.test(digits) ? digits : null;
}

export const readCpf = (text: string): string | null =>
  isCpf(text) ? removeMask('cpf', text) : null;

export const isGuardianEmpty = ({
  name,
  relationship,
  cpf,
  phone,
}: PatientValues['guardian']): boolean =>
  !name.trim() && !relationship && !onlyDigits(cpf) && !onlyDigits(phone);

/** O cadastro ligado só vale enquanto os dados são os dele. */
export function linkedGuardian({
  link,
  name,
  cpf,
  phone,
}: PatientValues['guardian']): GuardianLink | null {
  if (!link) return null;
  const isSame =
    name.trim() === link.name &&
    (!link.cpf || removeMask('cpf', cpf) === link.cpf) &&
    (!link.phone || removeMask('phone', phone) === link.phone);
  return isSame ? link : null;
}

const MESSAGES = {
  name: 'Escreva nome e sobrenome.',
  phone: 'Celular com DDD, por exemplo (11) 90000-0000.',
  cpf: 'CPF inválido. Confira os números.',
  birthFormat: 'Use o formato dd/mm/aaaa.',
  birthDate: 'Data de nascimento inválida.',
  minor: 'Obrigatório para menor de idade.',
  required: 'Obrigatório.',
  guardianCpf: 'CPF inválido.',
  email: 'E-mail inválido. Confira o endereço.',
  zipCode: 'CEP inválido. São 8 números.',
  confirmed: 'Confirme que foi um pedido da pessoa.',
};

const tooLong = (max: number) => `Use até ${max} caracteres.`;
const orNull = (text: string): string | null => text.trim() || null;

const wordsWithLetters = (name: string) =>
  name.split(/\s+/).filter((word) => /\p{L}/u.test(word)).length;

interface SchemaOptions {
  /** O dia de hoje no fuso da clínica. */
  today: string;
  /** Só nome, celular e origem. */
  isQuick?: boolean;
  /** O cadastro que já estava sem responsável pode continuar assim. */
  canMissGuardian?: boolean;
  /** Já estava marcado: desmarcar pede a confirmação. */
  hadNoPromotions?: boolean;
}

/** As regras do cadastro. Todos os erros saem de uma vez, de qualquer seção. */
export function patientSchema({
  today,
  isQuick = false,
  canMissGuardian = false,
  hadNoPromotions = false,
}: SchemaOptions): z.ZodType<PatientFields, PatientValues> {
  return z.custom<PatientValues>().transform((values, context) => {
    const refuse = (path: string, message: string) => {
      context.addIssue({ code: 'custom', message, path: path.split('.') });
    };
    const limit = (path: keyof PatientValues & keyof typeof LIMITS) => {
      const max = LIMITS[path];
      if (String(values[path]).trim().length > max) refuse(path, tooLong(max));
    };

    const name = values.name.trim().replace(/\s+/g, ' ');
    if (wordsWithLetters(name) < 2) refuse('name', MESSAGES.name);
    else limit('name');

    const birthDate = isQuick ? null : readBirthDate(values.birthDate, today);
    const isMinor = birthDate !== null && ageOn(birthDate, today) < ADULT_AGE;
    const phone = readPhone(values.phone);
    const withoutGuardian = canMissGuardian && isGuardianEmpty(values.guardian);
    const needsPhone = !isMinor || withoutGuardian;
    if (phone === null && (needsPhone || onlyDigits(values.phone))) {
      refuse('phone', MESSAGES.phone);
    }

    const isReferral = values.origin === 'REFERRAL';
    const referredByName =
      isReferral && values.isOtherReferrer
        ? orNull(values.referredByName)
        : null;
    if ((referredByName?.length ?? 0) > LIMITS.name) {
      refuse('referredByName', tooLong(LIMITS.name));
    }

    const cpf = readCpf(values.cpf);
    const email = orNull(values.email)?.toLowerCase() ?? null;
    const zipCode = onlyDigits(values.zipCode) || null;
    const { guardian } = values;
    if (!isQuick) {
      if (cpf === null && onlyDigits(values.cpf)) refuse('cpf', MESSAGES.cpf);
      if (birthDate === null && values.birthDate.trim()) {
        refuse(
          'birthDate',
          onlyDigits(values.birthDate).length < 8
            ? MESSAGES.birthFormat
            : MESSAGES.birthDate,
        );
      }
      if (isMinor && !withoutGuardian) {
        if (!guardian.name.trim()) refuse('guardian.name', MESSAGES.minor);
        else if (guardian.name.trim().length > LIMITS.name) {
          refuse('guardian.name', tooLong(LIMITS.name));
        }
        if (!guardian.relationship) {
          refuse('guardian.relationship', MESSAGES.required);
        }
        if (!readCpf(guardian.cpf)) {
          refuse(
            'guardian.cpf',
            onlyDigits(guardian.cpf) ? MESSAGES.guardianCpf : MESSAGES.minor,
          );
        }
        if (!readPhone(guardian.phone)) {
          refuse(
            'guardian.phone',
            onlyDigits(guardian.phone) ? MESSAGES.phone : MESSAGES.minor,
          );
        }
      }
      limit('otherAllergies');
      limit('address');
      limit('notes');
      if (email && !z.email().max(254).safeParse(email).success) {
        refuse('email', MESSAGES.email);
      }
      if (zipCode && zipCode.length !== 8) refuse('zipCode', MESSAGES.zipCode);
      if (
        hadNoPromotions &&
        !values.noPromotions &&
        !values.confirmedPromotions
      ) {
        refuse('confirmedPromotions', MESSAGES.confirmed);
      }
    }

    return {
      ...{ name, phone, cpf, birthDate, email, zipCode },
      sex: values.sex || null,
      address: orNull(values.address),
      origin: values.origin || null,
      referredByPatientId:
        isReferral && !values.isOtherReferrer
          ? (values.referrer?.id ?? null)
          : null,
      referredByName,
      allergies: values.allergies,
      otherAllergies: orNull(values.otherAllergies),
      contraindications: values.contraindications,
      notes: orNull(values.notes),
      tagIds: values.tagIds,
      noPromotions: values.noPromotions,
      guardian:
        isMinor && !withoutGuardian
          ? {
              name: guardian.name.trim().replace(/\s+/g, ' '),
              cpf: removeMask('cpf', guardian.cpf),
              phone: removeMask('phone', guardian.phone),
              relationship: guardian.relationship as Relationship,
              patientId: linkedGuardian(guardian)?.id ?? null,
            }
          : null,
    };
  });
}

const isSame = (a: unknown, b: unknown) =>
  JSON.stringify(Array.isArray(a) ? [...(a as string[])].sort() : a) ===
  JSON.stringify(Array.isArray(b) ? [...(b as string[])].sort() : b);

/** O que mudou num cadastro, pronto para enviar. Vazio: nada a salvar. */
export function changesOf(
  patient: PatientView,
  fields: PatientFields,
): PatientChanges {
  const { health, guardian, referredBy } = patient;
  const saved: PatientFields = {
    ...{ name: patient.name, phone: patient.phone, cpf: patient.cpf },
    ...{ birthDate: patient.birthDate, sex: patient.sex, guardian },
    ...{ email: patient.email, zipCode: patient.zipCode },
    ...{ address: patient.address, origin: patient.origin },
    referredByPatientId: referredBy?.patientId ?? null,
    referredByName: referredBy?.patientId ? null : (referredBy?.name ?? null),
    allergies: health?.allergies ?? [],
    otherAllergies: health?.otherAllergies ?? null,
    contraindications: health?.contraindications ?? [],
    notes: patient.notes,
    tagIds: patient.tags.map(({ id }) => id),
    noPromotions: patient.noPromotions,
  };
  const changed = (Object.keys(saved) as (keyof PatientFields)[]).filter(
    (field) => {
      if (field !== 'guardian') return !isSame(saved[field], fields[field]);
      // Aos 18, quem encerra o responsável é a própria data de nascimento.
      const next = fields.guardian;
      return (
        next !== null &&
        (Object.keys(next) as (keyof typeof next)[]).some(
          (key) => next[key] !== guardian?.[key],
        )
      );
    },
  );
  return {
    ...Object.fromEntries(changed.map((field) => [field, fields[field]])),
    ...(patient.noPromotions &&
      !fields.noPromotions && { confirmedPromotions: true }),
  };
}

/** As seções do cadastro, e os campos de cada uma. */
export const SECTIONS = [
  {
    id: 'identification',
    label: 'Identificação',
    fields: ['name', 'phone', 'cpf', 'birthDate', 'sex', 'guardian'],
  },
  {
    id: 'health',
    label: 'Saúde',
    fields: ['allergies', 'otherAllergies', 'contraindications'],
  },
  {
    id: 'contact',
    label: 'Contato e origem',
    fields: [
      ...(['email', 'zipCode', 'address', 'origin', 'referrer'] as const),
      ...(['referredByName', 'tagIds', 'noPromotions'] as const),
      ...(['confirmedPromotions', 'notes'] as const),
    ],
  },
] as const satisfies readonly {
  id: string;
  label: string;
  fields: readonly (keyof PatientValues)[];
}[];

export type SectionId = (typeof SECTIONS)[number]['id'];
