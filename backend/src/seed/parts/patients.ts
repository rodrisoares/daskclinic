import type {
  PatientCreation,
  PatientOrigin,
  PatientSex,
  Prisma,
  PromotionsRequest,
} from '@prisma/client';
import { DEFAULT_TIME_ZONE, localDate } from '../../common/utils/zoned-time';
import { INITIAL_TAGS } from '../../modules/patients/initial-tags';
import { ageOn, dateOf, monthOf } from '../../modules/patients/patient-dates';
import type { Allergy } from '../../modules/patients/patient-options';
import { nameKeys } from '../../modules/services/name-keys';
import { seedId } from '../seed-id';
import type { SeedPart } from '../seed-part';
import { type ClinicKey, clinicId, EXAMPLE_CLINICS, userId } from './accounts';
import { NEW_CLINIC_ID } from './new-clinic';

type TagName = (typeof INITIAL_TAGS)[number];

interface ExamplePatient {
  key: string;
  name: string;
  phone?: string;
  cpf?: string;
  age?: number;
  /** O dia, em quem faz aniversário no mês do seed. */
  birthday?: number;
  origin?: PatientOrigin;
  referredBy?: string;
  via?: PatientCreation;
  /** Quem cadastrou. `null`: a própria pessoa, pelo link. */
  by?: string | null;
  since: string;
  tags?: TagName[];
  allergies?: Allergy[];
  noPromotions?: { at: string; by: string | null; via?: PromotionsRequest };
  sex?: PatientSex;
  email?: string;
  zipCode?: string;
  address?: string;
  notes?: string;
  notesEdited?: { at: string; by: string };
  /** A chave de quem é a mãe. */
  mother?: string;
  inactiveSince?: string;
}

/** Os pacientes de exemplo, como nas telas. Quem indicou vem antes. */
export const EXAMPLE_PATIENTS: Partial<
  Record<ClinicKey, readonly ExamplePatient[]>
> = {
  modelo: [
    {
      ...{ key: 'juliana-prado', name: 'Juliana Prado', age: 34 },
      ...{ phone: '11993204410', cpf: '31820495779', origin: 'INSTAGRAM' },
      ...{ since: '2024-03-12', tags: ['VIP'], allergies: ['LIDOCAINE'] },
      ...{ sex: 'FEMALE', email: 'juliana.prado@exemplo.com' },
      zipCode: '04117040',
      address: 'Rua das Acácias, 120, ap. 52 · Vila Mariana, São Paulo/SP',
      notes:
        'Prefere horários pela manhã. Sensível a dor: oferecer anestésico tópico sem lidocaína.',
      notesEdited: { at: '2026-11-12', by: 'fernanda' },
    },
    {
      ...{ key: 'mariana-alves', name: 'Mariana Alves', age: 29 },
      ...{ phone: '11987654321', cpf: '40211833029', origin: 'GOOGLE' },
      ...{ since: '2025-08-05', allergies: ['LATEX'] },
    },
    {
      ...{ key: 'mariana-alves-souza', name: 'Mariana Alves Souza' },
      ...{ phone: '11987654321', via: 'QUICK', since: '2026-12-02' },
    },
    {
      ...{ key: 'paula-nunes', name: 'Paula Nunes', age: 41, birthday: 15 },
      ...{ phone: '11974125530', cpf: '25587011429', origin: 'REFERRAL' },
      ...{ since: '2025-04-08', referredBy: 'juliana-prado' },
    },
    {
      ...{ key: 'sofia-martins', name: 'Sofia Martins', age: 27 },
      ...{ phone: '11955018892', cpf: '16044298795', by: null },
      ...{ origin: 'ONLINE_BOOKING', since: '2026-12-08' },
    },
    {
      ...{ key: 'bianca-rocha', name: 'Bianca Rocha', age: 38 },
      ...{ phone: '11941206671', cpf: '08733156263', origin: 'INSTAGRAM' },
      since: '2026-01-14',
    },
    {
      ...{ key: 'larissa-costa', name: 'Larissa Costa', age: 31 },
      ...{ phone: '11977881290', cpf: '31277804516', origin: 'GOOGLE' },
      ...{ since: '2025-10-07', birthday: 22 },
    },
    {
      ...{ key: 'renata-dias', name: 'Renata Dias', age: 44 },
      ...{ phone: '11933457781', cpf: '22801966460', origin: 'REFERRAL' },
      since: '2025-09-16',
    },
    {
      ...{ key: 'manuela-dias', name: 'Manuela Dias', age: 16, birthday: 11 },
      ...{ cpf: '50122638476', origin: 'REFERRAL', mother: 'renata-dias' },
      since: '2026-12-01',
    },
    {
      ...{ key: 'camila-reis', name: 'Camila Reis', age: 34, birthday: 8 },
      ...{ phone: '11922104456', via: 'QUICK', since: '2026-11-17' },
    },
    {
      ...{ key: 'helena-duarte', name: 'Helena Duarte', age: 38 },
      ...{ phone: '11966333381', origin: 'WALK_IN', via: 'QUICK' },
      since: '2026-12-04',
    },
    {
      ...{ key: 'rafaela-gomes', name: 'Rafaela Gomes', age: 36 },
      ...{ phone: '11981102207', cpf: '19056322826', origin: 'INSTAGRAM' },
      since: '2025-02-11',
    },
    {
      ...{ key: 'patricia-lemos', name: 'Patrícia Lemos', age: 52 },
      ...{ phone: '11998213340', cpf: '27461583026', origin: 'GOOGLE' },
      since: '2023-05-09',
    },
    {
      ...{ key: 'cristina-moura', name: 'Cristina Moura', age: 45 },
      ...{ phone: '11984523317', cpf: '41537260871', origin: 'INSTAGRAM' },
      since: '2025-03-18',
      noPromotions: { at: '2026-11-20', by: 'fernanda', via: 'WHATSAPP' },
    },
    {
      ...{ key: 'gabriela-nunes', name: 'Gabriela Nunes', age: 33 },
      ...{ phone: '11972360458', cpf: '26391504725', origin: 'GOOGLE' },
      since: '2025-05-20',
      noPromotions: { at: '2026-12-02', by: null },
    },
    {
      ...{ key: 'teresa-campos', name: 'Teresa Campos', age: 58 },
      ...{ phone: '11963317204', cpf: '53091726452', origin: 'WALK_IN' },
      ...{ since: '2024-08-13', inactiveSince: '2026-09-15' },
    },
  ],
  // A mesma pessoa, com o mesmo CPF, tem um cadastro em cada clínica.
  jardins: [
    {
      ...{ key: 'juliana-prado', name: 'Juliana Prado', age: 34, by: 'ana' },
      ...{ phone: '11993204410', cpf: '31820495779', origin: 'INSTAGRAM' },
      since: '2026-12-10',
    },
    {
      ...{ key: 'livia-barros', name: 'Lívia Barros', age: 26, by: 'ana' },
      ...{ phone: '11954402871', cpf: '61820493750', origin: 'GOOGLE' },
      since: '2026-12-11',
    },
  ],
};

export const patientId = (clinic: ClinicKey, key: string) =>
  seedId(`patient:${clinic}:${key}`);

/** Uma manhã na clínica. */
const morning = (day: string) => new Date(`${day}T13:00:00Z`);

/** A data que dá esta idade hoje, no mês do seed ou bem longe dele. */
export function birthDateFor(
  { age, birthday }: Pick<ExamplePatient, 'age' | 'birthday'>,
  position: number,
  today: string,
): string | null {
  if (age === undefined) return null;
  const month = birthday
    ? monthOf(today)
    : ((monthOf(today) + 1 + (position % 10)) % 12) + 1;
  const day = birthday ?? 3 + position;
  const rest = `-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const year = Number(today.slice(0, 4)) - age;
  return ageOn(`${year}${rest}`, today) === age
    ? `${year}${rest}`
    : `${year - 1}${rest}`;
}

/** As 5 etiquetas de sempre. As que a pessoa criou ficam. */
async function restoreTags(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<Map<TagName, string>> {
  const existing = await tx.patientTag.findMany({
    where: { clinicId: id },
    select: { id: true, name: true },
  });
  const keys = await nameKeys(tx, [
    ...INITIAL_TAGS,
    ...existing.map(({ name }) => name),
  ]);
  const ids = new Map<TagName, string>();
  for (const [i, name] of INITIAL_TAGS.entries()) {
    const found =
      existing[
        keys.indexOf(keys[i], INITIAL_TAGS.length) - INITIAL_TAGS.length
      ];
    const tag = found
      ? await tx.patientTag.update({
          ...{ where: { id: found.id }, data: { name }, select: { id: true } },
        })
      : await tx.patientTag.create({
          ...{ data: { clinicId: id, name }, select: { id: true } },
        });
    ids.set(name, tag.id);
  }
  return ids;
}

/**
 * Os pacientes das telas e as etiquetas de todas as clínicas de exemplo. Os que
 * a pessoa cadastrou ficam. Se um deles usa o CPF de um exemplo, o exemplo fica
 * sem CPF.
 */
export const patients: SeedPart = {
  name: 'pacientes',
  async run({ tx, now }) {
    const today = localDate(now, DEFAULT_TIME_ZONE);
    let saved = 0;
    await restoreTags(tx, NEW_CLINIC_ID);
    for (const clinic of EXAMPLE_CLINICS) {
      const tags = await restoreTags(tx, clinicId(clinic));
      const examples = EXAMPLE_PATIENTS[clinic] ?? [];
      await saveClinic(tx, clinic, examples, { tags, today });
      saved += examples.length;
    }
    return saved;
  },
};

async function saveClinic(
  tx: Prisma.TransactionClient,
  clinic: ClinicKey,
  examples: readonly ExamplePatient[],
  { tags, today }: { tags: Map<TagName, string>; today: string },
): Promise<void> {
  const place = { clinicId: clinicId(clinic) };
  const ids = examples.map(({ key }) => patientId(clinic, key));
  const mine = { ...place, patientId: { in: ids } };
  await tx.patientTagAssignment.deleteMany({ where: mine });
  await tx.patientGuardian.deleteMany({ where: mine });
  // Os exemplos largam os CPFs de agora, que podem ter trocado entre si.
  await tx.patient.updateMany({
    where: { ...place, id: { in: ids } },
    data: { cpf: null },
  });
  const others = await tx.patient.findMany({
    where: { ...place, id: { notIn: ids } },
    select: { cpf: true },
  });
  const taken = new Set(others.map(({ cpf }) => cpf));
  const last = await tx.patient.findFirst({
    where: place,
    orderBy: { number: 'desc' },
    select: { number: true },
  });
  let number = last?.number ?? 0;
  for (const [i, example] of examples.entries()) {
    const { phone = null, cpf = null, origin = null, referredBy } = example;
    const { by = 'fernanda', noPromotions, inactiveSince } = example;
    const { sex = null, email = null, zipCode = null } = example;
    const { address = null, notes = null, notesEdited } = example;
    const data = {
      ...{ ...place, name: example.name, phone, origin },
      cpf: taken.has(cpf) ? null : cpf,
      birthDate: dateOf(birthDateFor(example, i, today)),
      ...{ sex, email, zipCode, address, notes },
      notesEditedAt: notesEdited ? morning(notesEdited.at) : null,
      notesEditedById: notesEdited ? userId(notesEdited.by) : null,
      referredByPatientId: referredBy ? patientId(clinic, referredBy) : null,
      referredByName: null,
      allergies: example.allergies ?? [],
      ...{ otherAllergies: null, contraindications: [] },
      noPromotions: noPromotions !== undefined,
      noPromotionsAt: noPromotions ? morning(noPromotions.at) : null,
      noPromotionsById: noPromotions?.by ? userId(noPromotions.by) : null,
      noPromotionsVia: noPromotions?.via ?? null,
      isActive: !inactiveSince,
      deactivatedAt: inactiveSince ? morning(inactiveSince) : null,
      createdVia: example.via ?? 'FULL',
      createdById: by && userId(by),
      createdAt: morning(example.since),
    } satisfies Partial<Prisma.PatientUncheckedCreateInput>;
    number += 1;
    await tx.patient.upsert({
      where: { id: ids[i] },
      create: { id: ids[i], number, ...data },
      update: data,
    });
    await tx.patientTagAssignment.createMany({
      data: (example.tags ?? []).map((name) => ({
        ...{ ...place, patientId: ids[i], tagId: tags.get(name) as string },
      })),
    });
    const mother = examples.find(({ key }) => key === example.mother);
    if (mother) {
      await tx.patientGuardian.create({
        data: {
          ...{ ...place, patientId: ids[i], name: mother.name },
          ...{ cpf: mother.cpf as string, phone: mother.phone as string },
          relationship: 'MOTHER',
          guardianPatientId: patientId(clinic, mother.key),
        },
      });
    }
  }
}
