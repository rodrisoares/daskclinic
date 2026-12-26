import { isDocument } from '../../modules/clinic-settings/clinic-document';
import { ageOn, monthOf } from '../../modules/patients/patient-dates';
import type { SeedContext } from '../seed-part';
import { clinicId } from './accounts';
import {
  birthDateFor,
  EXAMPLE_PATIENTS,
  patientId,
  patients,
} from './patients';

type Row = Record<string, unknown> & { id: string; name: string };
type Args = { where: Record<string, unknown>; create?: Row; data?: Row };

/** Só o que o seed usa: o que já está no banco, e o que foi gravado. */
async function run(
  existing: { tags?: string[]; cpfs?: string[]; last?: number } = {},
) {
  const saved: Row[] = [];
  const tags: string[] = [];
  const guardians: Row[] = [];
  const nothing = () => Promise.resolve({ count: 0 });
  const saveTag = ({ data }: Args) => {
    tags.push((data as Row).name);
    return Promise.resolve({ id: `tag-${tags.length}` });
  };
  const tx = {
    $queryRaw: (_sql: unknown, names: string[]) =>
      Promise.resolve(names.map((name) => ({ key: name.toLowerCase() }))),
    patientTag: {
      findMany: () =>
        Promise.resolve(
          (existing.tags ?? []).map((name) => ({ id: name, name })),
        ),
      ...{ update: saveTag, create: saveTag },
    },
    patientTagAssignment: { deleteMany: nothing, createMany: nothing },
    patientGuardian: {
      deleteMany: nothing,
      create: ({ data }: Args) => Promise.resolve(guardians.push(data as Row)),
    },
    patient: {
      updateMany: nothing,
      findMany: () =>
        Promise.resolve((existing.cpfs ?? []).map((cpf) => ({ cpf }))),
      findFirst: () =>
        Promise.resolve(existing.last ? { number: existing.last } : null),
      upsert: ({ create }: Args) => Promise.resolve(saved.push(create as Row)),
    },
  };
  const now = new Date('2026-12-26T12:00:00Z');
  const count = await patients.run({ tx, now } as unknown as SeedContext);
  return { count, saved, tags, guardians };
}

it('os pacientes das telas, e as etiquetas nas 8 clínicas', async () => {
  const { count, saved, tags, guardians } = await run();
  expect(count).toBe(18);
  expect(tags).toHaveLength(8 * 5);
  const named = (key: string) =>
    saved.find(({ id }) => id === patientId('modelo', key));
  expect(named('juliana-prado')).toMatchObject({
    ...{ clinicId: clinicId('modelo'), number: 1, allergies: ['LIDOCAINE'] },
  });
  expect(named('sofia-martins')).toMatchObject({ createdById: null });
  expect(named('manuela-dias')).toMatchObject({ phone: null });
  expect(named('teresa-campos')).toMatchObject({ isActive: false });
  expect(guardians).toMatchObject([{ name: 'Renata Dias' }]);
});

it('o exemplo cede o CPF, e os números seguem os da clínica', async () => {
  const { saved, tags } = await run({
    ...{ tags: ['vip', 'Minha'], cpfs: ['31820495779'], last: 40 },
  });
  expect(saved[0]).toMatchObject({ cpf: null, number: 41 });
  expect(tags).toHaveLength(8 * 5);
});

it('a idade é a da tela em qualquer dia, e só faz aniversário no mês quem deve', () => {
  const examples = Object.values(EXAMPLE_PATIENTS).flat();
  for (const { cpf } of examples) {
    if (cpf) expect(isDocument('CPF', cpf)).toBe(true);
  }
  for (const today of ['2026-12-26', '2027-01-01', '2028-02-29']) {
    examples.forEach((example, i) => {
      const birthDate = birthDateFor(example, i % 16, today);
      if (example.age === undefined) return expect(birthDate).toBeNull();
      expect(ageOn(birthDate as string, today)).toBe(example.age);
      expect(monthOf(birthDate as string) === monthOf(today)).toBe(
        example.birthday !== undefined,
      );
    });
  }
});
