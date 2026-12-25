import type { PrismaClient } from '@prisma/client';
import { testDatabaseUrl } from '../../test/integration/test-database';
import { createTestPrisma } from '../../test/integration/test-prisma';
import { runSeed } from '../run-seed';
import { accounts, clinicId, clinics, userId } from './accounts';
import { clinicSettings } from './clinic-settings';
import { newClinic } from './new-clinic';
import { subscriptions } from './subscriptions';

let prisma: PrismaClient;
const id = clinicId('modelo');
const seed = () =>
  runSeed({
    url: testDatabaseUrl(),
    env: {},
    parts: [clinics, accounts, subscriptions, newClinic, clinicSettings],
    now: new Date('2026-12-25T12:00:00Z'),
    log: jest.fn(),
  });
const state = async () => ({
  clinic: await prisma.clinic.findUniqueOrThrow({
    where: { id },
    omit: { updatedAt: true },
  }),
  hours: await prisma.businessHours.findMany({
    where: { clinicId: id },
    orderBy: { weekday: 'asc' },
    select: { weekday: true, opensAt: true, closesAt: true },
  }),
  settings: await prisma.clinicSettings.findUniqueOrThrow({
    where: { clinicId: id },
    select: { arrivalAlertMinutes: true },
  }),
  closures: await prisma.clinicClosure.findMany({
    where: { clinicId: id },
    orderBy: { startDate: 'asc' },
    select: { name: true, scope: true, startDate: true },
  }),
  slugChanges: await prisma.clinicSlugChange.count({ where: { clinicId: id } }),
});

beforeAll(async () => {
  prisma = createTestPrisma();
  await seed();
});
afterAll(() => prisma.$disconnect());

it('a Clínica Modelo vem preenchida, e as outras como nascem', async () => {
  expect(await state()).toMatchObject({
    clinic: { document: '00000000000100', city: 'São Paulo', logoFileId: null },
    settings: { arrivalAlertMinutes: 15 },
    closures: [
      { scope: 'MUNICIPAL', startDate: new Date('2027-01-25') },
      { scope: 'STATE', startDate: new Date('2027-07-09') },
    ],
  });
  expect((await state()).hours.at(-1)).toEqual({
    ...{ weekday: 6, opensAt: '08:00', closesAt: '13:00' },
  });
  const jardins = { clinicId: clinicId('jardins') };
  expect(await prisma.businessHours.count({ where: jardins })).toBe(5);
});

it('rodar de novo desfaz o que foi mudado ao testar', async () => {
  const before = await state();
  const holiday = await prisma.nationalHoliday.findFirstOrThrow();
  await prisma.storedFile.create({
    data: {
      ...{ id, clinicId: id, kind: 'LOGO', storageKey: 'x', sizeBytes: 9 },
      ...{ mimeType: 'image/png', uploadedById: userId('ana') },
    },
  });
  await prisma.clinic.update({
    where: { id },
    data: { slug: 'mudou', city: null, logoFileId: id, storageUsedBytes: 9 },
  });
  await prisma.clinicSlugChange.create({
    data: {
      ...{ clinicId: id, fromSlug: 'clinica-modelo', toSlug: 'mudou' },
      reservedUntil: new Date('2027-03-01'),
      changedById: userId('ana'),
    },
  });
  await prisma.clinicClosure.create({
    data: {
      ...{ clinicId: id, kind: 'NATIONAL_HOLIDAY', name: holiday.name },
      ...{ startDate: holiday.date, endDate: holiday.date, isClosed: false },
      nationalHolidayId: holiday.id,
    },
  });
  await prisma.businessHours.deleteMany({ where: { clinicId: id } });

  await seed();

  expect(await state()).toEqual(before);
});
