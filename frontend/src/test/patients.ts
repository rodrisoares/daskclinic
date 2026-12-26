import type {
  PatientRow,
  PatientsList,
  PatientSuggestion,
  PatientView,
  TagWithCount,
} from '@/lib/patients/patients-api';

/** Um cadastro completo, menos o que o teste mudar. */
export const patientRow = (changes: Partial<PatientRow> = {}): PatientRow => ({
  id: 'juliana',
  name: 'Juliana Prado',
  phone: '11993204410',
  contactPhone: '11993204410',
  cpf: '52998224725',
  birthDate: '1992-03-10',
  age: 34,
  origin: 'INSTAGRAM',
  referredBy: null,
  tags: [{ id: 'vip', name: 'VIP' }],
  noPromotions: false,
  isActive: true,
  missing: [],
  isMinor: false,
  guardian: null,
  guardianOf: [],
  birthday: null,
  duplicates: [],
  health: { allergies: ['LIDOCAINE'], otherAllergies: null },
  createdAt: '2024-03-05T15:00:00.000Z',
  createdVia: 'FULL',
  createdBy: 'Fernanda Lopes',
  ...changes,
});

/** Só com nome e celular, e o celular de outro cadastro. */
export const quickRow = (changes: Partial<PatientRow> = {}): PatientRow =>
  patientRow({
    id: 'mariana-2',
    name: 'Mariana Alves Souza',
    phone: '11987654321',
    contactPhone: '11987654321',
    ...{ cpf: null, birthDate: null, age: null, origin: null, tags: [] },
    missing: ['CPF', 'BIRTH_DATE'],
    duplicates: [{ id: 'mariana', name: 'Mariana Alves', reason: 'PHONE' }],
    health: { allergies: [], otherAllergies: null },
    createdAt: '2026-12-02T15:00:00.000Z',
    createdVia: 'QUICK',
    ...changes,
  });

/** Quem tem menos de 18 anos, com o responsável, que também é paciente. */
export const minorRow = (changes: Partial<PatientRow> = {}): PatientRow =>
  patientRow({
    id: 'manuela',
    name: 'Manuela Dias',
    phone: null,
    contactPhone: '11933457781',
    cpf: '15350946056',
    birthDate: '2010-12-11',
    age: 16,
    origin: 'REFERRAL',
    ...{ tags: [], isMinor: true, birthday: '11/12' },
    guardian: {
      ...{ name: 'Renata Dias', relationship: 'MOTHER', patientId: 'renata' },
    },
    health: { allergies: ['NONE_KNOWN'], otherAllergies: null },
    ...changes,
  });

/** O cadastro inteiro de uma linha da lista. */
export const patientView = (
  changes: Partial<PatientView> = {},
  row: PatientRow = patientRow(),
): PatientView => ({
  ...row,
  ...{ sex: null, email: null, zipCode: null, address: null, notes: null },
  guardian: null,
  health: row.health && { ...row.health, contraindications: [] },
  ...{ promotions: null, notesEdited: null, referrals: [] },
  ...changes,
});

export const TAGS: TagWithCount[] = [
  { id: 'corporal', name: 'Corporal', patients: 0 },
  { id: 'vip', name: 'VIP', patients: 1 },
];

export const patientsList = (
  changes: Partial<PatientsList> = {},
): PatientsList => {
  const patients = changes.patients ?? [patientRow(), minorRow(), quickRow()];
  return {
    summary: {
      ...{ active: 3, inactive: 1, incomplete: 1, birthdays: 1 },
      duplicates: {
        count: 1,
        first: {
          names: ['Mariana Alves', 'Mariana Alves Souza'],
          reason: 'PHONE',
          phone: '11987654321',
        },
      },
    },
    month: 12,
    tags: TAGS,
    page: 1,
    pageSize: 50,
    total: patients.length,
    ...changes,
    patients,
  };
};

export const suggestion = (
  changes: Partial<PatientSuggestion> = {},
): PatientSuggestion => ({
  id: 'renata',
  name: 'Renata Dias',
  contactPhone: '11933457781',
  cpf: '11144477735',
  age: 44,
  isActive: true,
  ...changes,
});
