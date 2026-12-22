import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { testDatabaseUrl } from '../test/integration/test-database';
import { createTestPrisma } from '../test/integration/test-prisma';
import { runSeed } from './run-seed';
import { seedId } from './seed-id';
import type { SeedPart } from './seed-part';

/** Uma parte só do teste, na tabela do registro de erros. */
const ENDPOINT = '/teste-do-seed';
const EXAMPLES = ['um', 'dois'];
const examples: SeedPart = {
  name: 'erros de teste',
  async run({ tx, now }) {
    for (const name of EXAMPLES) {
      const data = row(name, now);
      await tx.errorLog.upsert({
        where: { id: seedId(`teste:${name}`) },
        create: { id: seedId(`teste:${name}`), ...data },
        update: data,
      });
    }
    return EXAMPLES.length;
  },
};
const row = (name: string, lastSeenAt: Date) => ({
  method: 'GET',
  endpoint: ENDPOINT,
  statusCode: 500,
  message: name,
  messageHash: name,
  lastSeenAt,
});

let prisma: PrismaClient;
const log = jest.fn<void, [string]>();
const seed = (parts: SeedPart[], now?: Date) =>
  runSeed({ url: testDatabaseUrl(), env: {}, parts, now, log });
const rows = () =>
  prisma.errorLog.findMany({
    where: { endpoint: ENDPOINT },
    orderBy: { messageHash: 'asc' },
  });
const clean = () =>
  prisma.errorLog.deleteMany({ where: { endpoint: ENDPOINT } });

beforeAll(() => {
  prisma = createTestPrisma();
});
beforeEach(async () => {
  log.mockReset();
  await clean();
});
afterAll(async () => {
  await clean();
  await prisma.$disconnect();
});

it('rodar de novo volta os exemplos ao original, com as datas novas, e deixa o resto como está', async () => {
  await seed([examples], new Date('2026-12-01T10:00:00Z'));
  const mine = await prisma.errorLog.create({
    data: { id: randomUUID(), ...row('zz-da-pessoa', new Date(0)) },
  });
  await prisma.errorLog.update({
    where: { id: seedId('teste:um') },
    data: { message: 'mudado à mão' },
  });

  const now = new Date('2026-12-22T10:00:00Z');
  await seed([examples], now);

  const [dois, um, other, ...rest] = await rows();
  expect(rest).toEqual([]);
  expect(dois).toMatchObject({ message: 'dois', lastSeenAt: now });
  expect(um).toMatchObject({ message: 'um', lastSeenAt: now });
  expect(other).toEqual(mine);
  expect(log).toHaveBeenLastCalledWith('pronto.');
});

it('uma parte que falha no banco desfaz as anteriores', async () => {
  const broken: SeedPart = {
    name: 'repetidos',
    run: ({ tx, now }) =>
      tx.errorLog.create({ data: row('um', now) }).then(() => 1),
  };
  await expect(seed([examples, broken])).rejects.toThrow(
    /A parte "repetidos" falhou, e nada foi gravado/,
  );
  expect(await rows()).toEqual([]);
});

it('dois seeds ao mesmo tempo não se atropelam', async () => {
  await Promise.all([seed([examples]), seed([examples]), seed([examples])]);
  expect(await rows()).toHaveLength(EXAMPLES.length);
});

it('o seed de verdade roda duas vezes no banco com todas as migrations', async () => {
  await runSeed({ url: testDatabaseUrl(), env: {}, log });
  await runSeed({ url: testDatabaseUrl(), env: {}, log });
});

it('sem o banco, diz o motivo em português e não mostra a senha', async () => {
  const url = new URL(testDatabaseUrl());
  url.pathname = '/daskclinic_nao_existe';
  const failure = await runSeed({ url: url.toString(), env: {}, log }).catch(
    (err: unknown) => err as Error,
  );
  expect(failure?.message).toBe(
    'o banco "daskclinic_nao_existe" não existe. Confira o nome do banco na URL.',
  );
});
