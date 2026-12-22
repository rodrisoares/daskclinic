import type { PrismaClient } from '@prisma/client';
import { testDatabaseUrl } from '../../test/integration/test-database';
import { createTestPrisma } from '../../test/integration/test-prisma';
import { runSeed } from '../run-seed';
import { SEED_PARTS } from '../seed-parts';
import { userId } from './accounts';

let prisma: PrismaClient;
const NOW = new Date('2026-12-22T12:00:00Z');
const seed = () =>
  runSeed({
    url: testDatabaseUrl(),
    env: {},
    parts: SEED_PARTS,
    now: NOW,
    log: jest.fn(),
  });

beforeAll(async () => {
  prisma = createTestPrisma();
  await seed();
});
afterAll(() => prisma.$disconnect());

const where = (person: string) => ({
  userId: userId(person),
  kind: { startsWith: 'example.' },
});

it('cada papel tem os avisos da tela dele, com os não lidos e os adiados', async () => {
  const counts = [];
  for (const person of ['ana', 'fernanda', 'carla', 'bruno', 'julia']) {
    const rows = await prisma.notification.findMany({ where: where(person) });
    counts.push([
      person,
      rows.length,
      rows.filter((row) => !row.readAt && !row.snoozedUntil).length,
      rows.filter((row) => row.snoozedUntil && row.snoozedUntil > NOW).length,
    ]);
  }
  expect(counts).toEqual([
    ['ana', 22, 5, 2],
    ['fernanda', 21, 4, 1],
    ['carla', 13, 3, 1],
    ['bruno', 26, 6, 2],
    ['julia', 17, 3, 2],
  ]);
});

it('as datas são contadas a partir do dia do seed', async () => {
  const rows = await prisma.notification.findMany({ where: where('ana') });
  const find = (title: string) => rows.find((row) => row.title === title);
  expect(find('Segurança')).toMatchObject({
    body: 'Novo acesso pelo Chrome no Windows, em 22/12, 06:42.',
    isFixed: true,
    createdAt: new Date('2026-12-22T09:42:00Z'),
  });
  expect(find('Paciente cancelou')?.body).toContain('de quinta, 24/12');
  expect(find('Validade próxima')).toMatchObject({
    createdAt: new Date('2026-12-21T10:00:00Z'),
    snoozedUntil: new Date('2026-12-23T12:00:00Z'),
  });
});

it('rodar de novo desfaz o que foi mudado nos exemplos', async () => {
  await prisma.notification.updateMany({
    where: { ...where('carla'), isFixed: false },
    data: { removedAt: NOW, readAt: NOW, snoozedUntil: null },
  });
  await seed();
  const rows = await prisma.notification.findMany({ where: where('carla') });
  expect(rows.filter((row) => row.removedAt)).toEqual([]);
  expect(rows.filter((row) => !row.readAt)).toHaveLength(4);
});
