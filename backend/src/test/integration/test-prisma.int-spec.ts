import type { PrismaClient } from '@prisma/client';
import { TEST_APP_ROLE } from './test-database';
import { createAppRolePrisma, createTestPrisma } from './test-prisma';

/** Os clientes do Prisma dos testes abrem a sessão como a API: em UTC. */
describe('clientes do Prisma dos testes', () => {
  const session = async (client: PrismaClient) => {
    try {
      const [row] = await client.$queryRaw<
        { me: string; tz: string; db: string }[]
      >`SELECT current_user AS me, current_setting('TimeZone') AS tz,
          current_database() AS db`;
      return row;
    } finally {
      await client.$disconnect();
    }
  };

  it('o superusuário, no banco de teste e em UTC', async () => {
    const row = await session(createTestPrisma());

    expect(row.db).toBe('daskclinic_test');
    expect(row.tz).toBe('UTC');
    expect(row.me).not.toBe(TEST_APP_ROLE);
  });

  it('o papel dos testes, em UTC', async () => {
    const row = await session(createAppRolePrisma());

    expect(row).toEqual({
      me: TEST_APP_ROLE,
      tz: 'UTC',
      db: 'daskclinic_test',
    });
  });
});
