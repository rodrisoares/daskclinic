import type { PrismaClient } from '@prisma/client';
import { testDatabaseUrl } from '../../test/integration/test-database';
import { createTestPrisma } from '../../test/integration/test-prisma';
import { runSeed } from '../run-seed';
import { accounts, clinicId, clinics, userId } from './accounts';
import { clinicSettings } from './clinic-settings';
import { newClinic } from './new-clinic';
import { professionals } from './professionals';
import { serviceId, services } from './services';
import { subscriptions } from './subscriptions';
import { team } from './team';

let prisma: PrismaClient;
const modelo = { clinicId: clinicId('modelo') };
const seed = () =>
  runSeed({
    url: testDatabaseUrl(),
    env: {},
    parts: [
      ...[clinics, accounts, subscriptions, newClinic, team],
      ...[clinicSettings, services, professionals],
    ],
    now: new Date('2026-12-25T12:00:00Z'),
    log: jest.fn(),
  });
const state = async () => ({
  profiles: await prisma.professionalProfile.findMany({
    orderBy: { id: 'asc' },
    omit: { updatedAt: true, createdAt: true },
  }),
  schedules: await prisma.workSchedule.findMany({
    orderBy: [
      { professionalId: 'asc' },
      { weekday: 'asc' },
      { opensAt: 'asc' },
    ],
    omit: { id: true },
  }),
  links: await prisma.professionalService.findMany({
    orderBy: [{ professionalId: 'asc' }, { serviceId: 'asc' }],
    omit: { id: true, updatedAt: true, createdAt: true },
  }),
});
const profileOf = (key: string) =>
  prisma.professionalProfile.findFirstOrThrow({
    where: { ...modelo, member: { userId: userId(key) } },
    include: { schedules: true, services: true },
  });
const clean = async () => {
  await prisma.workSchedule.deleteMany();
  await prisma.professionalService.deleteMany();
  await prisma.professionalProfile.deleteMany();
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

it('as três pessoas da Clínica Modelo vêm como nas telas', async () => {
  expect(await prisma.professionalProfile.count({ where: modelo })).toBe(3);
  const ana = await profileOf('ana');
  expect(ana).toMatchObject({
    ...{ displayName: 'Dra. Ana Lima', council: 'CRBM 12345/SP' },
    ...{ showOnline: true, isActive: true },
  });
  expect(ana.schedules).toHaveLength(10);
  expect(ana.services.filter((row) => row.priceCents)).toMatchObject([
    { serviceId: serviceId('peeling-quimico'), priceCents: 32000 },
  ]);
  const beatriz = await profileOf('beatriz');
  expect([beatriz.schedules.length, beatriz.services.length]).toEqual([11, 10]);
  // As duas versões são de antes da última mudança da clínica.
  for (const [key, service] of [
    ['carla', 'limpeza-de-pele'],
    ['beatriz', 'preenchimento-labial'],
  ]) {
    const { services: links } = await profileOf(key);
    const own = links.filter((row) => row.protocolSteps);
    expect(own).toMatchObject([
      { serviceId: serviceId(service), protocolUpdatedById: userId(key) },
    ]);
    const clinic = await prisma.service.findUniqueOrThrow({
      where: { id: serviceId(service) },
    });
    expect(own[0].protocolSeenSteps).not.toEqual(clinic.protocolSteps);
    expect(own[0].protocolUpdatedAt?.getTime()).toBeLessThan(
      clinic.protocolUpdatedAt?.getTime() ?? 0,
    );
  }
});

it('nas outras clínicas, os perfis são como nascem', async () => {
  const others = await prisma.professionalProfile.findMany({
    where: { clinicId: { not: modelo.clinicId } },
    include: { schedules: true, services: true, member: true },
  });
  expect(others.length).toBeGreaterThan(0);
  for (const row of others) {
    expect(row).toMatchObject({
      ...{ showOnline: false, specialty: null, schedules: [], services: [] },
    });
  }
});

it('rodar de novo desfaz as mudanças nos exemplos', async () => {
  const before = await state();
  await seed();
  expect(await state()).toEqual(before);
  const { id } = await profileOf('carla');
  await prisma.professionalProfile.update({
    where: { id },
    data: { displayName: 'X', color: '#475467', showOnline: false },
  });
  await prisma.workSchedule.deleteMany({ where: { professionalId: id } });
  await prisma.professionalService.updateMany({
    where: { professionalId: id },
    data: { isActive: false, priceCents: 1 },
  });
  await seed();
  expect(await state()).toEqual(before);
});
