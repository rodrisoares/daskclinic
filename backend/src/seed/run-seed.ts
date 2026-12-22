import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import {
  connectionTarget,
  describeConnectionError,
} from '../database/connection-error';
import { databaseName, withUtcSession } from '../database/database-url';
import type { SeedPart } from './seed-part';
import { SEED_PARTS } from './seed-parts';
import { assertSeedTarget } from './seed-target';

const MIGRATIONS_DIR = resolve(__dirname, '..', 'prisma', 'migrations');
const TIMEOUT_MS = 120_000;
/** A trava do seed no Postgres. O número só precisa ser sempre o mesmo. */
const LOCK_KEY = 20_261_222;

type Env = Record<string, string | undefined>;

export interface SeedOptions {
  parts?: readonly SeedPart[];
  now?: Date;
  log?: (message: string) => void;
  migrationsDir?: string;
}

/** As migrations da pasta que ainda não estão no banco. */
export async function pendingMigrations(
  prisma: PrismaClient,
  migrationsDir = MIGRATIONS_DIR,
): Promise<string[]> {
  const expected = readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const [table] = await prisma.$queryRaw<{ found: boolean }[]>`
    SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS found`;
  if (!table?.found) return expected;
  const rows = await prisma.$queryRaw<{ name: string }[]>`
    SELECT migration_name AS name FROM public._prisma_migrations
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
  const applied = new Set(rows.map((row) => row.name));
  return expected.filter((name) => !applied.has(name));
}

/**
 * Grava os dados de exemplo, tudo numa transação: se uma parte falha, nada
 * fica pela metade. Dois seeds ao mesmo tempo esperam um pelo outro.
 */
export async function seedDatabase(
  prisma: PrismaClient,
  {
    parts = SEED_PARTS,
    now = new Date(),
    log = console.log,
    migrationsDir,
  }: SeedOptions = {},
): Promise<void> {
  const pending = await pendingMigrations(prisma, migrationsDir);
  if (pending.length > 0) {
    throw new Error(
      `Faltam migrations neste banco (${pending.join(', ')}). Rode o npm run setup, ou o npx prisma migrate deploy, e tente de novo.`,
    );
  }
  if (parts.length === 0) {
    log('ainda não há dados de exemplo nesta versão. Nada foi gravado.');
    return;
  }
  const done = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY}::bigint)`;
      const lines: string[] = [];
      for (const part of parts) {
        try {
          lines.push(`${part.name}: ${await part.run({ tx, now })}`);
        } catch (err: unknown) {
          throw new Error(
            `A parte "${part.name}" falhou, e nada foi gravado: ${describeConnectionError(err)}`,
            { cause: err },
          );
        }
      }
      return lines;
    },
    { maxWait: 10_000, timeout: TIMEOUT_MS },
  );
  // Só depois de a transação fechar: antes, os dados ainda podiam voltar atrás.
  done.forEach((line) => log(line));
  log('pronto.');
}

/** Confere o destino, conecta como o dono do banco e grava os exemplos. */
export async function runSeed({
  url,
  env = process.env,
  ...options
}: SeedOptions & { url: string | undefined; env?: Env }): Promise<void> {
  if (!url?.trim()) {
    throw new Error(
      'O backend/.env não tem a DIRECT_URL. Rode antes o npm run setup.',
    );
  }
  const target = assertSeedTarget(url.trim(), env);
  const { log = console.log } = options;
  log(
    `banco: ${databaseName(target)}, em ${target.hostname}:${target.port || '5432'}.`,
  );
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: withUtcSession(url.trim()) }),
  });
  try {
    await prisma.$queryRaw`SELECT 1`.catch((err: unknown) => {
      throw new Error(describeConnectionError(err, connectionTarget(target)), {
        cause: err,
      });
    });
    await seedDatabase(prisma, options);
  } finally {
    await prisma.$disconnect();
  }
}
