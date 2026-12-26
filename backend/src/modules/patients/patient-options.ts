/** O que a pessoa marca no cadastro, na ordem das telas. */
export const ALLERGIES = [
  ...(['NONE_KNOWN', 'LIDOCAINE', 'LATEX'] as const),
  ...(['HYALURONIC_ACID', 'IODINE', 'DIPYRONE'] as const),
] as const;
export type Allergy = (typeof ALLERGIES)[number];

export const CONTRAINDICATIONS = [
  ...(['PREGNANT_OR_NURSING', 'ANTICOAGULANT', 'AUTOIMMUNE'] as const),
  ...(['RECURRENT_HERPES', 'PACEMAKER', 'DIABETES', 'KELOID'] as const),
] as const;
export type Contraindication = (typeof CONTRAINDICATIONS)[number];

/** As origens pela ordem dos rótulos: Agendamento online, Google, Indicação… */
export const ORIGINS_BY_LABEL = [
  ...(['ONLINE_BOOKING', 'GOOGLE', 'REFERRAL'] as const),
  ...(['INSTAGRAM', 'OTHER', 'WALK_IN'] as const),
] as const;

export const PAGE_SIZE = 50;
export const MAX_SUGGESTIONS = 8;
export const MAX_PHONE_OWNERS = 5;
export const MAX_TAGS = 50;
export const MAX_TAGS_PER_PATIENT = 10;
export const ADULT_AGE = 18;
export const FIRST_BIRTH_DATE = '1900-01-01';
