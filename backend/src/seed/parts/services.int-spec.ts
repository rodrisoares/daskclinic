import type { PrismaClient } from '@prisma/client';
import { testDatabaseUrl } from '../../test/integration/test-database';
import { createTestPrisma } from '../../test/integration/test-prisma';
import { runSeed } from '../run-seed';
import { accounts, clinicId, clinics, userId } from './accounts';
import { newClinic } from './new-clinic';
import { EXAMPLE_SERVICES, serviceId, services } from './services';
import { subscriptions } from './subscriptions';

let prisma: PrismaClient;
const modelo = { clinicId: clinicId('modelo') };
const seed = () =>
  runSeed({
    url: testDatabaseUrl(),
    env: {},
    parts: [clinics, accounts, subscriptions, newClinic, services],
    now: new Date('2026-12-25T12:00:00Z'),
    log: jest.fn(),
  });
const catalog = async () => ({
  services: await prisma.service.findMany({
    where: modelo,
    orderBy: { id: 'asc' },
    omit: { updatedAt: true },
  }),
  categories: await prisma.serviceCategory.findMany({
    orderBy: [{ clinicId: 'asc' }, { sortOrder: 'asc' }],
    omit: { updatedAt: true },
  }),
});
const nameOf = async (key: string) =>
  (await prisma.service.findUnique({ where: { id: serviceId(key) } }))?.name;
const rename = (key: string, name: string) =>
  prisma.service.update({ where: { id: serviceId(key) }, data: { name } });
/** Um serviço cadastrado por quem testa. */
const mine = async (name: string) => {
  const category = await prisma.serviceCategory.findFirstOrThrow({
    where: modelo,
  });
  return prisma.service.create({
    data: {
      ...{ ...modelo, name, categoryId: category.id, kind: 'PROCEDURE' },
      ...{ durationMinutes: 30, priceCents: 1, color: '#475467' },
    },
  });
};

beforeAll(async () => {
  prisma = createTestPrisma();
  await prisma.professionalService.deleteMany();
  await prisma.service.deleteMany();
  await seed();
});
afterAll(async () => {
  await prisma.service.deleteMany();
  await prisma.$disconnect();
});

it('os 17 serviços na Clínica Modelo, e só as categorias nas outras', async () => {
  const { services: rows, categories } = await catalog();
  expect(rows).toHaveLength(17);
  expect(rows.filter(({ isActive }) => !isActive)).toMatchObject([
    { name: 'Peeling de diamante' },
  ]);
  const written = rows.filter(({ protocolSteps }) => protocolSteps);
  expect(written.map(({ name }) => name).sort()).toEqual([
    ...['Limpeza de pele', 'Preenchimento labial'],
  ]);
  expect(written[0].protocolUpdatedById).toBe(userId('ana'));
  expect(await prisma.service.count()).toBe(17);
  const jardins = clinicId('jardins');
  expect(categories.filter((row) => row.clinicId === jardins)).toHaveLength(5);
});

it('rodar de novo desfaz as mudanças nos exemplos, mesmo com os nomes trocados', async () => {
  const before = await catalog();
  await seed();
  expect(await catalog()).toEqual(before);

  await rename('microagulhamento', 'provisório');
  await rename('peeling-quimico', 'Microagulhamento');
  await rename('microagulhamento', 'Peeling químico');
  await prisma.service.update({
    where: { id: serviceId('preenchimento-labial') },
    data: { priceCents: 1, protocolSteps: [{ id: 'x', text: 'x' }] },
  });
  await prisma.serviceCategory.updateMany({
    where: { ...modelo, sortOrder: 1 },
    data: { name: 'Provisório' },
  });
  await prisma.serviceCategory.updateMany({
    where: { ...modelo, sortOrder: 2 },
    data: { name: 'facial' },
  });
  await seed();
  expect(await catalog()).toEqual(before);
});

it('o serviço da pessoa fica, e o exemplo cede o nome a ele', async () => {
  await rename('retorno', 'Retorno mudado');
  await rename('skinbooster', 'Outro nome');
  const made = [
    ...[await mine('RETORNO'), await mine('Skinbooster')],
    ...[await mine('skinbooster (Exemplo)'), await mine('Só meu')],
  ];
  await seed();
  await seed();
  expect(await nameOf('retorno')).toBe('Retorno (exemplo)');
  expect(await nameOf('skinbooster')).toBe('Skinbooster (exemplo 2)');
  const ids = made.map(({ id }) => id);
  const kept = { where: { id: { in: ids } }, orderBy: { id: 'asc' } } as const;
  expect(await prisma.service.findMany(kept)).toEqual(
    [...made].sort((a, b) => (a.id < b.id ? -1 : 1)),
  );

  // Sem os dela, os exemplos voltam aos nomes das telas.
  await prisma.service.deleteMany({ where: { id: { in: ids } } });
  await seed();
  const names = (await catalog()).services.map(({ name }) => name);
  expect(names.sort()).toEqual(EXAMPLE_SERVICES.map(({ name }) => name).sort());
});
