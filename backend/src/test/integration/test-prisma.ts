import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import {
  DB_SESSION_TIME_ZONE,
  withUtcSession,
} from '../../database/database-url';
import { TEST_APP_ROLE, testDatabaseUrl } from './test-database';

/**
 * Clientes do Prisma dos testes de integração, sempre no `daskclinic_test`.
 *
 * - `createTestPrisma`: o superusuário da DIRECT_URL. Ignora o RLS e serve
 *   para montar os dados dos testes.
 * - `createAppRolePrisma`: troca para o papel dos testes, que tem as mesmas
 *   permissões do papel da API. É o caminho da API, sujeito ao RLS.
 *
 * Os dois abrem a sessão em UTC, como a API: sem isso, o padrão
 * `CURRENT_TIMESTAMP` gravaria a hora do fuso do servidor.
 */
export function createTestPrisma(): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: withUtcSession(testDatabaseUrl()),
    }),
  });
}

export function createAppRolePrisma(
  role: string = TEST_APP_ROLE,
): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({
      // O `options` da URL passaria por cima deste: os dois ajustes vão aqui.
      connectionString: testDatabaseUrl(),
      options: `-c role=${role} -c timezone=${DB_SESSION_TIME_ZONE}`,
    }),
  });
}
