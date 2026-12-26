import type { PrismaClient } from '@prisma/client';
import { testDatabaseUrl } from '../../test/integration/test-database';
import { createTestPrisma } from '../../test/integration/test-prisma';
import { runSeed } from '../run-seed';
import { accounts, clinicId, clinics, userId } from './accounts';
import { newClinic } from './new-clinic';
import { EXAMPLE_PATIENTS, patientId, patients } from './patients';
import { subscriptions } from './subscriptions';

let prisma: PrismaClient;
const modelo = { clinicId: clinicId('modelo') };
const JULIANA = '31820495779';
const seed = () =>
  runSeed({
    url: testDatabaseUrl(),
    env: {},
    parts: [clinics, accounts, subscriptions, newClinic, patients],
    now: new Date('2026-12-26T12:00:00Z'),
    log: jest.fn(),
  });
const everything = async () => ({
  patients: await prisma.patient.findMany({
    orderBy: { id: 'asc' },
    omit: { updatedAt: true },
    include: { tags: { select: { tag: { select: { name: true } } } } },
  }),
  guardians: await prisma.patientGuardian.findMany({
    omit: { id: true, createdAt: true, updatedAt: true },
  }),
  tags: await prisma.patientTag.findMany({
    orderBy: [{ clinicId: 'asc' }, { name: 'asc' }],
    select: { clinicId: true, name: true },
  }),
});
const change = (key: string, data: object) =>
  prisma.patient.update({ where: { id: patientId('modelo', key) }, data });
const clean = async () => {
  await prisma.patientTagAssignment.deleteMany();
  await prisma.patientGuardian.deleteMany();
  await prisma.patient.updateMany({ data: { referredByPatientId: null } });
  await prisma.patient.deleteMany();
  await prisma.patientTag.deleteMany();
};

beforeAll(async () => {
  prisma = createTestPrisma();
  await clean();
  await seed();
});
afterAll(async () => {
  await clean();
  await prisma.$disconnect();
});

it('os pacientes das telas, com o mesmo CPF em duas clínicas', async () => {
  const { patients: rows, guardians, tags } = await everything();
  expect(rows).toHaveLength(18);
  expect(rows.filter((row) => row.clinicId === modelo.clinicId)).toHaveLength(
    EXAMPLE_PATIENTS.modelo?.length as number,
  );
  expect(rows.filter(({ cpf }) => cpf === JULIANA)).toHaveLength(2);
  expect(rows.filter(({ isActive }) => !isActive)).toMatchObject([
    { name: 'Teresa Campos' },
  ]);
  expect(guardians).toMatchObject([
    { name: 'Renata Dias', relationship: 'MOTHER', phone: '11933457781' },
  ]);
  expect(tags).toHaveLength(8 * 5);
  const by = (name: string) =>
    rows.find((row) => row.name === name)?.noPromotionsById;
  expect(by('Cristina Moura')).toBe(userId('fernanda'));
  expect(by('Gabriela Nunes')).toBeNull();
});

it('rodar de novo desfaz as mudanças, e o que a pessoa cadastrou fica', async () => {
  const before = await everything();
  await seed();
  expect(await everything()).toEqual(before);

  // Dois exemplos com os CPFs trocados, e um a menos na lista.
  await change('juliana-prado', { cpf: null, allergies: [] });
  await change('mariana-alves', { cpf: JULIANA });
  await change('bianca-rocha', { isActive: false, deactivatedAt: new Date() });
  await prisma.patientTag.updateMany({
    where: { ...modelo, name: 'Corporal' },
    data: { name: 'CORPORAL' },
  });
  await seed();
  expect(await everything()).toEqual(before);

  const mine = await prisma.patient.create({
    data: {
      ...{ ...modelo, number: 900, name: 'Só Minha', createdVia: 'QUICK' },
      ...{ phone: '11900000000' },
    },
  });
  await change('juliana-prado', { cpf: null });
  await prisma.patient.update({
    where: { id: mine.id },
    data: { cpf: JULIANA },
  });
  await seed();
  const find = (id: string) =>
    prisma.patient.findUniqueOrThrow({ where: { id } });
  expect((await find(mine.id)).cpf).toBe(JULIANA);
  expect((await find(patientId('modelo', 'juliana-prado'))).cpf).toBeNull();
});
