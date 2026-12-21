import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { TEST_APP_ROLE, testDatabaseUrl } from './test-database';

/**
 * Clientes do Prisma dos testes de integração, sempre no `daskclinic_test`.
 *
 * - `createTestPrisma`: o superusuário da DIRECT_URL. Ignora o RLS e serve
 *   para montar os dados dos testes.
 * - `createAppRolePrisma`: troca para o papel dos testes, que tem as mesmas
 *   permissões do papel da API. É o caminho da API, sujeito ao RLS.
 */
export function createTestPrisma(): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: testDatabaseUrl() }),
  });
}

export function createAppRolePrisma(
  role: string = TEST_APP_ROLE,
): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: testDatabaseUrl(),
      options: `-c role=${role}`,
    }),
  });
}
