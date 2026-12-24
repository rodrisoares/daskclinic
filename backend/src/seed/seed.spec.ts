import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PrismaClient } from '@prisma/client';
import { runSeed, seedDatabase } from './run-seed';
import { seedId } from './seed-id';
import type { SeedPart } from './seed-part';
import { SEED_PARTS } from './seed-parts';
import { assertSeedTarget } from './seed-target';

const LOCAL = 'postgresql://postgres:segredo@localhost:5432/daskclinic';

describe('seedId', () => {
  it('é um UUID, igual para a mesma chave e diferente para outra', () => {
    expect(seedId('clinic:modelo')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(seedId('clinic:modelo')).toBe(seedId('clinic:modelo'));
    expect(seedId('clinic:modelo')).not.toBe(seedId('clinic:outra'));
  });

  it('não muda de uma versão para outra: os bancos já gravados dependem dele', () => {
    expect(seedId('clinic:modelo')).toBe(
      'b451ec65-7e2f-54dd-83e3-650d2eaaf844',
    );
  });
});

describe('assertSeedTarget', () => {
  it.each([
    LOCAL,
    'postgresql://postgres:segredo@LOCALHOST/daskclinic',
    'postgresql://postgres:segredo@127.0.0.1:5434/daskclinic_test',
    'postgresql://postgres:segredo@[::1]:5432/daskclinic',
    `${LOCAL}?host=127.0.0.1`,
  ])('aceita um banco desta máquina: %s', (url) => {
    expect(assertSeedTarget(url).protocol).toBe('postgresql:');
  });

  it.each([
    'postgresql://postgres:segredo@db.exemplo.com/daskclinic',
    'postgresql://postgres:segredo@localhost.exemplo.com/daskclinic',
    'postgresql://postgres:segredo@192.168.0.10/daskclinic',
    `${LOCAL}?host=db.exemplo.com`,
  ])('recusa outro servidor, sem mostrar a senha: %s', (url) => {
    expect(() => assertSeedTarget(url, {})).toThrow(/só entram num banco/);
    expect(() => assertSeedTarget(url, {})).not.toThrow(/segredo/);
  });

  it('recusa produção, mesmo num banco local', () => {
    expect(() => assertSeedTarget(LOCAL, { NODE_ENV: 'production' })).toThrow(
      /não entram em produção/,
    );
  });
});

describe('seedDatabase', () => {
  let dir: string;
  let applied: string[];
  let hasTable: boolean;
  const log = jest.fn<void, [string]>();
  const now = new Date('2026-12-22T12:00:00Z');
  const tx = { $executeRaw: jest.fn() };
  const $transaction = jest.fn();
  const prisma = {
    $transaction,
    $queryRaw: jest.fn((sql: TemplateStringsArray) =>
      Promise.resolve(
        sql[0].includes('to_regclass')
          ? [{ found: hasTable }]
          : applied.map((name) => ({ name })),
      ),
    ),
  } as unknown as PrismaClient;
  const seed = (parts?: SeedPart[]) =>
    seedDatabase(prisma, { parts, now, log, migrationsDir: dir });
  const lines = () => log.mock.calls.map(([line]) => line);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'daskclinic-seed-'));
    mkdirSync(join(dir, '1_init'));
    mkdirSync(join(dir, '2_contas'));
    writeFileSync(join(dir, 'migration_lock.toml'), '');
    applied = ['1_init', '2_contas'];
    hasTable = true;
    log.mockReset();
    tx.$executeRaw.mockReset().mockResolvedValue(0);
    $transaction
      .mockReset()
      .mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx));
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('roda as partes na ordem, com a mesma transação e a mesma hora', async () => {
    const order: string[] = [];
    const part = (name: string, rows: number): SeedPart => ({
      name,
      run: async (context) => {
        expect(context).toEqual({ tx, now });
        order.push(name);
        return rows;
      },
    });
    await seed([part('contas', 5), part('pacientes', 12)]);
    expect(order).toEqual(['contas', 'pacientes']);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(lines()).toEqual(['contas: 5', 'pacientes: 12', 'pronto.']);
  });

  it('para na parte que falha, diz qual foi e não anuncia nada como gravado', async () => {
    const last = jest.fn();
    await expect(
      seed([
        { name: 'contas', run: async () => 5 },
        { name: 'agenda', run: () => Promise.reject(new Error('sem sala')) },
        { name: 'vendas', run: last },
      ]),
    ).rejects.toThrow('A parte "agenda" falhou, e nada foi gravado: sem sala');
    expect(last).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it('sem partes, avisa e não abre transação', async () => {
    await seed([]);
    expect(lines()).toEqual([
      'ainda não há dados de exemplo nesta versão. Nada foi gravado.',
    ]);
    expect($transaction).not.toHaveBeenCalled();
  });

  it('recusa um banco com migration faltando, e diz qual', async () => {
    applied = ['1_init'];
    await expect(seed([])).rejects.toThrow(
      /Faltam migrations neste banco \(2_contas\)/,
    );
  });

  it('num banco sem tabela nenhuma, faltam todas', async () => {
    hasTable = false;
    await expect(seed([])).rejects.toThrow(/\(1_init, 2_contas\)/);
  });

  it('sem opções, confere as migrations do projeto', async () => {
    hasTable = false;
    await expect(seedDatabase(prisma)).rejects.toThrow(/_platform_clinics\)/);
  });
});

describe('runSeed', () => {
  const log = jest.fn();

  it.each([undefined, '', '  '])(
    'sem a DIRECT_URL (%p), diz o que fazer',
    (url) =>
      expect(runSeed({ url, env: {}, log })).rejects.toThrow(/npm run setup/),
  );

  it('diz em qual banco vai gravar e devolve a falha da conexão', async () => {
    const print = jest.spyOn(console, 'log').mockImplementation();
    const url = (port: string) =>
      `postgresql://x:y@localhost${port}/daskclinic`;
    // Na porta 1 ninguém responde.
    await expect(
      runSeed({ url: url(':1'), env: {}, parts: [] }),
    ).rejects.toThrow();
    expect(print).toHaveBeenCalledWith('banco: daskclinic, em localhost:1.');
    print.mockRestore();
  });

  it('recusa outro servidor antes de conectar', async () => {
    await expect(
      runSeed({
        url: 'postgresql://postgres:segredo@db.exemplo.com/daskclinic',
        env: {},
        log,
      }),
    ).rejects.toThrow(/só entram num banco/);
    expect(log).not.toHaveBeenCalled();
  });
});

it('cada parte tem um nome só dela', () => {
  const names = SEED_PARTS.map((part) => part.name);
  expect(new Set(names).size).toBe(names.length);
});
