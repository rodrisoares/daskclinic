import { api } from '@/lib/api/client';

export type Origin =
  | 'INSTAGRAM'
  | 'REFERRAL'
  | 'GOOGLE'
  | 'WALK_IN'
  /** Só o próprio sistema a dá, a quem se cadastra pelo link. */
  | 'ONLINE_BOOKING'
  | 'OTHER';
export type Sex = 'FEMALE' | 'MALE' | 'OTHER';
export type Relationship =
  'MOTHER' | 'FATHER' | 'GRANDPARENT' | 'LEGAL_GUARDIAN' | 'OTHER';
export type Allergy =
  | 'NONE_KNOWN'
  | 'LIDOCAINE'
  | 'LATEX'
  | 'HYALURONIC_ACID'
  | 'IODINE'
  | 'DIPYRONE';
export type Contraindication =
  | 'PREGNANT_OR_NURSING'
  | 'ANTICOAGULANT'
  | 'AUTOIMMUNE'
  | 'RECURRENT_HERPES'
  | 'PACEMAKER'
  | 'DIABETES'
  | 'KELOID';
/** O que falta para o cadastro ficar completo. */
export type Missing = 'CPF' | 'BIRTH_DATE' | 'GUARDIAN';

export interface PatientTag {
  id: string;
  name: string;
}

export interface TagWithCount extends PatientTag {
  /** Quantos pacientes a têm. */
  patients: number;
}

interface PatientHealth {
  allergies: Allergy[];
  otherAllergies: string | null;
}

export interface PatientDuplicate {
  id: string;
  name: string;
  reason: 'PHONE' | 'NAME_AND_BIRTH';
}

export interface PatientRow {
  id: string;
  name: string;
  /** O da própria pessoa, só os números. */
  phone: string | null;
  /** No menor sem celular próprio, é o do responsável. */
  contactPhone: string | null;
  cpf: string | null;
  /** "aaaa-mm-dd". */
  birthDate: string | null;
  age: number | null;
  origin: Origin | null;
  referredBy: { patientId: string | null; name: string } | null;
  tags: PatientTag[];
  noPromotions: boolean;
  isActive: boolean;
  /** Vazio: o cadastro está completo. */
  missing: Missing[];
  isMinor: boolean;
  /** Só do menor. */
  guardian: {
    name: string;
    relationship: Relationship;
    patientId: string | null;
  } | null;
  /** Os menores de quem a pessoa é responsável. */
  guardianOf: string[];
  /** "dd/mm", só de quem está nos aniversariantes do mês. */
  birthday: string | null;
  duplicates: PatientDuplicate[];
  /** `null`: oculto no acesso de suporte. */
  health: PatientHealth | null;
  createdAt: string;
  createdVia: 'QUICK' | 'FULL';
  createdBy: string | null;
}

export interface PatientGuardian {
  name: string;
  cpf: string;
  phone: string;
  relationship: Relationship;
  /** O cadastro do responsável, quando ele também é paciente. */
  patientId: string | null;
}

/** Como a pessoa pediu para não receber promoções. */
export type PromotionsRequest = 'IN_PERSON' | 'WHATSAPP' | 'PHONE';

export interface Referral {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: string;
}

export interface PatientView extends Omit<PatientRow, 'guardian' | 'health'> {
  sex: Sex | null;
  email: string | null;
  zipCode: string | null;
  address: string | null;
  notes: string | null;
  guardian: PatientGuardian | null;
  health: (PatientHealth & { contraindications: Contraindication[] }) | null;
  /** Quem marcou "não quer receber promoções", e quando. `null`: recebe. */
  promotions: {
    at: string;
    by: string | null;
    via: PromotionsRequest | null;
  } | null;
  /** A última mudança das observações. `null` também para quem só consulta. */
  notesEdited: { at: string; by: string | null } | null;
  /** Quem veio por indicação da pessoa, do mais novo para o mais antigo. */
  referrals: Referral[];
}

/** O que a pessoa preenche num cadastro. */
export interface PatientFields {
  name: string;
  phone: string | null;
  cpf: string | null;
  birthDate: string | null;
  sex: Sex | null;
  email: string | null;
  zipCode: string | null;
  address: string | null;
  origin: Origin | null;
  /** Quem indicou: um paciente ou um nome, nunca os dois. */
  referredByPatientId: string | null;
  referredByName: string | null;
  allergies: Allergy[];
  otherAllergies: string | null;
  contraindications: Contraindication[];
  notes: string | null;
  tagIds: string[];
  noPromotions: boolean;
  guardian: PatientGuardian | null;
}

/** Só o que mudou. */
export type PatientChanges = Partial<PatientFields> & {
  /** A pessoa pediu para voltar a receber promoções. */
  confirmedPromotions?: true;
  promotionsVia?: PromotionsRequest;
};

export type NewPatient = { mode: 'QUICK' | 'FULL'; name: string } & Partial<
  Omit<PatientFields, 'name'>
>;

export type PatientSituation = 'ACTIVE' | 'INACTIVE' | 'ALL';
export type PatientSort =
  | 'name'
  | 'phone'
  | 'cpf'
  | 'age'
  | 'origin'
  | 'tags'
  | 'createdAt'
  | 'missing';

export interface PatientsQuery {
  search?: string;
  situation: PatientSituation;
  incomplete?: true;
  birthdays?: true;
  noPromotions?: true;
  origin?: Origin;
  tagId?: string;
  sort: PatientSort;
  direction: 'asc' | 'desc';
  page: number;
}

export interface PatientsList {
  summary: {
    active: number;
    inactive: number;
    incomplete: number;
    birthdays: number;
    /** `null` para quem não é dono: só os donos juntam cadastros. */
    duplicates: {
      count: number;
      first: {
        names: [string, string];
        reason: PatientDuplicate['reason'];
        phone: string | null;
      } | null;
    } | null;
  };
  /** O mês dos aniversariantes, de 1 a 12. */
  month: number;
  tags: TagWithCount[];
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

export interface PatientOwner {
  id: string;
  name: string;
  isActive: boolean;
}

/** De quem já são o celular e o CPF digitados. */
export interface PatientCheck {
  phoneOwners: PatientOwner[];
  cpfOwner: PatientOwner | null;
}

const ROOT = '/patients';
const TAGS = '/patient-tags';

/** As rotas dos pacientes da clínica aberta. */
export const patientsApi = {
  list: (query: PatientsQuery, signal?: AbortSignal) =>
    api.get<PatientsList>(ROOT, { params: query, signal }),
  suggestions: (
    params: { search: string; adultsOnly?: true; exceptId?: string },
    signal?: AbortSignal,
  ) =>
    api.get<{ patients: PatientSuggestion[] }>(`${ROOT}/suggestions`, {
      params,
      signal,
    }),
  /** Vai no corpo, para o CPF não ficar no endereço. */
  check: (
    fields: { phone?: string; cpf?: string; exceptId?: string },
    signal?: AbortSignal,
  ) => api.post<PatientCheck>(`${ROOT}/check`, fields, { signal }),
  one: (id: string, signal?: AbortSignal) =>
    api.get<PatientView>(`${ROOT}/${encodeURIComponent(id)}`, { signal }),
  create: (patient: NewPatient) => api.post<PatientView>(ROOT, patient),
  save: (id: string, changes: PatientChanges) =>
    api.patch<PatientView>(`${ROOT}/${id}`, changes),
  deactivate: (id: string) => api.post<PatientView>(`${ROOT}/${id}/deactivate`),
  reactivate: (id: string) => api.post<PatientView>(`${ROOT}/${id}/reactivate`),
  tags: (signal?: AbortSignal) =>
    api.get<{ tags: TagWithCount[] }>(TAGS, { signal }),
  createTag: (name: string) =>
    api.post<{ tag: PatientTag; tags: TagWithCount[] }>(TAGS, { name }),
  renameTag: (id: string, name: string) =>
    api.patch<{ tags: TagWithCount[] }>(`${TAGS}/${id}`, { name }),
  /** Tira a etiqueta de todos os pacientes. */
  deleteTag: (id: string) =>
    api.delete<{ tags: TagWithCount[] }>(`${TAGS}/${id}`),
};
