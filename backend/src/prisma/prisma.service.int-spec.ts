import type { Client } from 'pg';
import { runAsSystem } from '../common/context/request-context';
import {
  TEST_APP_ROLE,
  testAppRoleUrl,
  testDatabaseUrl,
} from '../test/integration/test-database';
import { connectTestClient } from '../test/integration/test-pg';
import { PrismaService } from './prisma.service';

/**
 * A conferência da subida contra o banco de teste: a API só sobe com um papel
 * sujeito ao RLS e explica quando o banco não responde.
 */
describe('PrismaService no banco', () => {
  const BYPASS_ROLE = 'daskclinic_int_bypass';
  const originalUrl = process.env.DATABASE_URL;
  let admin: Client;

  /** Tira o papel provisório, também o que sobrou de uma rodada interrompida. */
  async function dropBypassRole(): Promise<void> {
    await admin.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${BYPASS_ROLE}') THEN
          REVOKE USAGE ON SCHEMA public FROM ${BYPASS_ROLE};
          DROP ROLE ${BYPASS_ROLE};
        END IF;
      END
      $$`);
  }

  beforeAll(async () => {
    admin = await connectTestClient();
    // Papel provisório com BYPASSRLS, sem login: só serve para este teste.
    await dropBypassRole();
    await admin.query(`CREATE ROLE ${BYPASS_ROLE} NOLOGIN BYPASSRLS`);
    await admin.query(`GRANT USAGE ON SCHEMA public TO ${BYPASS_ROLE}`);
  });

  afterAll(async () => {
    await dropBypassRole();
    await admin.end();
    process.env.DATABASE_URL = originalUrl;
  });

  /** Sobe um PrismaService com a URL dada e devolve o resultado da conferência. */
  async function startWith(url: string): Promise<PrismaService> {
    process.env.DATABASE_URL = url;
    const service = new PrismaService();
    try {
      await service.onModuleInit();
      return service;
    } catch (err: unknown) {
      await service.$disconnect();
      throw err;
    }
  }

  it('sobe com o papel da API e consulta como ele', async () => {
    const service = await startWith(testAppRoleUrl());
    try {
      // Pelo proxy do RLS, toda consulta precisa de contexto.
      const rows = await runAsSystem(
        () => service.$queryRaw<{ me: string }[]>`SELECT current_user AS me`,
      );

      expect(rows[0].me).toBe(TEST_APP_ROLE);
    } finally {
      await service.$disconnect();
    }
  });

  it('não sobe com o superusuário', async () => {
    await expect(startWith(testDatabaseUrl())).rejects.toThrow(
      'A API não sobe sem o RLS: a DATABASE_URL usa um superusuário',
    );
  });

  it('não sobe com um papel com BYPASSRLS', async () => {
    await expect(startWith(testAppRoleUrl(BYPASS_ROLE))).rejects.toThrow(
      'o papel da DATABASE_URL tem BYPASSRLS',
    );
  });

  it('não sobe com a senha errada, e a mensagem não mostra a senha', async () => {
    const url = new URL(testAppRoleUrl());
    url.password = 'senha-errada-de-teste';

    const error = await startWith(url.toString()).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(Error);
    // Os testes entram como o superusuário e trocam de papel depois.
    expect((error as Error).message).toMatch(
      /^Sem conexão com o banco pela DATABASE_URL: senha recusada para o papel "[^"]+"\./,
    );
    expect((error as Error).message).not.toContain('senha-errada-de-teste');
    expect((error as Error).message).not.toContain('\ufffd');
  });

  it('não sobe com o banco fora do ar, e diz onde procurou', async () => {
    const url = new URL(testAppRoleUrl());
    url.port = '1';

    await expect(startWith(url.toString())).rejects.toThrow(
      `Sem conexão com o banco pela DATABASE_URL: o Postgres não respondeu em ${url.hostname}:1.`,
    );
  });

  it('não sobe com um banco que não existe', async () => {
    const url = new URL(testAppRoleUrl());
    url.pathname = '/daskclinic_nao_existe';

    await expect(startWith(url.toString())).rejects.toThrow(
      'Sem conexão com o banco pela DATABASE_URL: o banco "daskclinic_nao_existe" não existe.',
    );
  });
});
