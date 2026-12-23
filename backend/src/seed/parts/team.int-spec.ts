import type { PrismaClient } from '@prisma/client';
import { testDatabaseUrl } from '../../test/integration/test-database';
import { createTestPrisma } from '../../test/integration/test-prisma';
import { runSeed } from '../run-seed';
import { accounts, clinicId, clinics, userId } from './accounts';
import { subscriptions } from './subscriptions';
import { team } from './team';

const NOW = new Date('2026-12-23T12:00:00Z');
const MODELO = clinicId('modelo');
let prisma: PrismaClient;
const seed = () =>
  runSeed({
    url: testDatabaseUrl(),
    env: {},
    parts: [clinics, accounts, subscriptions, team],
    now: NOW,
    log: jest.fn(),
  });
const invites = () =>
  prisma.clinicInvite.findMany({
    where: { clinicId: MODELO, status: 'PENDING' },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, role: true, expiresAt: true },
  });

beforeAll(async () => {
  prisma = createTestPrisma();
  await seed();
});
afterAll(() => prisma.$disconnect());

it('a Clínica Modelo tem um convite pendente e um vencido, com as 4 vagas em uso', async () => {
  expect(await invites()).toMatchObject([
    { name: 'Marina Castro', role: 'PROFESSIONAL' },
    { name: 'Tatiane Moura', role: 'RECEPTION' },
  ]);
  const [pending, expired] = await invites();
  expect(pending.expiresAt > NOW).toBe(true);
  expect(expired.expiresAt < NOW).toBe(true);
  expect(
    await prisma.clinicMember.count({
      where: {
        clinicId: MODELO,
        isActive: true,
        OR: [{ role: 'PROFESSIONAL' }, { alsoAttends: true }],
      },
    }),
  ).toBe(3);
});

it('rodar de novo restaura o convite aceito ou refeito, sem repetir o histórico', async () => {
  const [pending] = await invites();
  await prisma.clinicInvite.update({
    where: { id: pending.id },
    data: {
      status: 'ACCEPTED',
      acceptedAt: NOW,
      acceptedUserId: userId('marina'),
    },
  });
  await prisma.clinicMember.create({
    data: { clinicId: MODELO, userId: userId('marina'), role: 'PROFESSIONAL' },
  });
  await prisma.clinicInvite.create({
    data: {
      clinicId: MODELO,
      email: 'marina.castro@exemplo.com',
      name: 'Marina',
      role: 'RECEPTION',
      tokenHash: 'outro',
      expiresAt: NOW,
      lastSentAt: NOW,
      invitedById: userId('ana'),
    },
  });

  await seed();

  expect((await invites())[0].id).toBe(pending.id);
  expect(await invites()).toHaveLength(2);
  expect(
    await prisma.clinicMember.count({
      where: { clinicId: MODELO, userId: userId('marina') },
    }),
  ).toBe(0);
  expect(await prisma.seatChange.count({ where: { clinicId: MODELO } })).toBe(
    1,
  );
});
