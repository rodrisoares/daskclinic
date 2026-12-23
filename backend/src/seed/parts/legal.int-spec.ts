import type { PrismaClient } from '@prisma/client';
import { testDatabaseUrl } from '../../test/integration/test-database';
import { createTestPrisma } from '../../test/integration/test-prisma';
import { runSeed } from '../run-seed';
import { accounts, clinics, userId } from './accounts';
import { legal } from './legal';

let prisma: PrismaClient;
const seed = () =>
  runSeed({
    url: testDatabaseUrl(),
    env: {},
    parts: [clinics, accounts, legal],
    now: new Date('2026-12-22T12:00:00Z'),
    log: jest.fn(),
  });
const acceptances = () =>
  prisma.legalAcceptance.findMany({ orderBy: { id: 'asc' } });

beforeAll(async () => {
  prisma = createTestPrisma();
  await seed();
});
afterAll(() => prisma.$disconnect());

it('rodar de novo desfaz os aceites feitos ao testar', async () => {
  const before = await acceptances();
  const terms = await prisma.legalDocumentVersion.findFirstOrThrow({
    where: { kind: 'TERMS_OF_USE', version: 2 },
  });
  const [{ clinicId }] = before;
  await prisma.legalAcceptance.create({
    data: { versionId: terms.id, userId: userId('lucas'), clinicId },
  });

  await seed();

  expect(await acceptances()).toEqual(before);
});
