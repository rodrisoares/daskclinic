import { setTimeout as sleep } from 'node:timers/promises';
import {
  Body,
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  Injectable,
  Module,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { FastifyRequest } from 'fastify';
import { configureApp } from '../app.factory';
import {
  runAsClinic,
  runAsSystem,
  runAsUser,
  runInRequestContext,
  setRequestIdentity,
  type StaffRole,
} from '../common/context/request-context';
import {
  TEST_APP_ROLE,
  testAppRoleUrl,
} from '../test/integration/test-database';
import { PrismaModule } from './prisma.module';
import { PrismaService } from './prisma.service';
import { MissingRlsContextError } from './rls-client';

/**
 * O proxy do RLS no banco de teste, com o papel dos testes: os GUCs de cada
 * contexto chegam ao banco por todos os caminhos do cliente, valem só dentro
 * da própria transação e acompanham cada requisição HTTP.
 */

const CLINIC_A = '11111111-1111-4111-8111-111111111111';
const CLINIC_B = '22222222-2222-4222-8222-222222222222';
const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SUPPORT_A = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const supportOf = (accessId: string) => ({
  ...{ accessId, clinicId: CLINIC_B, staffId: USER_A, viewedAsUserId: USER_A },
});

/** O que as funções do banco leem dos GUCs, como as políticas vão ler. */
interface GucRow {
  userId: string | null;
  clinicId: string | null;
  platformRole: string | null;
  supportAccess: boolean;
  role: string;
}

const NO_GUCS = {
  userId: null,
  clinicId: null,
  platformRole: null,
  supportAccess: false,
};

function readGucs(prisma: PrismaService): Promise<GucRow[]> {
  return prisma.$queryRaw<GucRow[]>`
    SELECT app_user_id() AS "userId",
           app_clinic_id() AS "clinicId",
           app_platform_role() AS "platformRole",
           app_support_access() AS "supportAccess",
           current_user::text AS "role"`;
}

async function gucsOf(prisma: PrismaService): Promise<Omit<GucRow, 'role'>> {
  const [{ role: _role, ...gucs }] = await readGucs(prisma);
  return gucs;
}

describe('proxy do RLS no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  let prisma: PrismaService;

  beforeAll(async () => {
    process.env.DATABASE_URL = testAppRoleUrl();
    prisma = new PrismaService();
    await prisma.onModuleInit();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    process.env.DATABASE_URL = originalUrl;
  });

  it('consulta como o papel dos testes, sujeito ao RLS', async () => {
    const [row] = await runAsSystem(() => readGucs(prisma));

    expect(row.role).toBe(TEST_APP_ROLE);
  });

  it.each<[string, () => Promise<Omit<GucRow, 'role'>>, Omit<GucRow, 'role'>]>([
    [
      'runAsSystem: só o papel SYSTEM',
      () => runAsSystem(() => gucsOf(prisma)),
      { ...NO_GUCS, platformRole: 'SYSTEM' },
    ],
    [
      'runAsClinic: só a clínica, sem papel da plataforma',
      () => runAsClinic(CLINIC_A, () => gucsOf(prisma)),
      { ...NO_GUCS, clinicId: CLINIC_A },
    ],
    [
      'runAsUser: só o usuário',
      () => runAsUser(USER_A, () => gucsOf(prisma)),
      { ...NO_GUCS, userId: USER_A },
    ],
    [
      'requisição sem ninguém: tudo vazio',
      () => runInRequestContext(() => gucsOf(prisma)),
      NO_GUCS,
    ],
    [
      'requisição completa, no acesso de suporte',
      () =>
        runInRequestContext(() => {
          setRequestIdentity({
            userId: USER_A,
            clinicId: CLINIC_B,
            platformRole: 'ATTENDANT',
            support: supportOf(SUPPORT_A),
          });
          return gucsOf(prisma);
        }),
      {
        userId: USER_A,
        clinicId: CLINIC_B,
        platformRole: 'ATTENDANT',
        supportAccess: true,
      },
    ],
  ])('%s', async (_name, run, expected) => {
    await expect(run()).resolves.toEqual(expected);
  });

  it('a transação interativa, a em lote e o SQL cru levam os mesmos GUCs', async () => {
    await runAsClinic(CLINIC_A, async () => {
      const interactive = await prisma.$transaction(async (tx) => {
        const [first] = await tx.$queryRaw<{ c: string }[]>`
          SELECT app_clinic_id() AS c`;
        await tx.$executeRaw`SELECT 1`;
        const [second] = await tx.$queryRaw<{ c: string }[]>`
          SELECT app_clinic_id() AS c`;
        return [first.c, second.c];
      });
      expect(interactive).toEqual([CLINIC_A, CLINIC_A]);

      const batch = await prisma.$transaction([
        prisma.$queryRaw<{ c: string }[]>`SELECT app_clinic_id() AS c`,
        prisma.$queryRawUnsafe<{ c: string }[]>(
          'SELECT app_clinic_id() AS c, $1::int AS n',
          7,
        ),
      ]);
      expect(batch).toEqual([[{ c: CLINIC_A }], [{ c: CLINIC_A, n: 7 }]]);

      await expect(
        prisma.$executeRawUnsafe('SELECT app_clinic_id()'),
      ).resolves.toBe(1);
    });
  });

  it('os GUCs valem só na própria transação: nada passa para a próxima consulta', async () => {
    // Mais rodadas que conexões no pool: cada conexão é reaproveitada.
    for (let round = 0; round < 15; round++) {
      const clinic = round % 2 === 0 ? CLINIC_A : CLINIC_B;
      await expect(
        runAsClinic(clinic, () => gucsOf(prisma)),
      ).resolves.toMatchObject({ clinicId: clinic, platformRole: null });
      await expect(runAsSystem(() => gucsOf(prisma))).resolves.toEqual({
        ...NO_GUCS,
        platformRole: 'SYSTEM',
      });
    }
  });

  it('um erro no meio da transação desfaz tudo e não deixa os GUCs na conexão', async () => {
    await expect(
      runAsClinic(CLINIC_A, () =>
        prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT 1`;
          throw new Error('falha no meio');
        }),
      ),
    ).rejects.toThrow('falha no meio');

    await expect(runAsUser(USER_A, () => gucsOf(prisma))).resolves.toEqual({
      ...NO_GUCS,
      userId: USER_A,
    });
  });

  it('consultas ao mesmo tempo, de clínicas diferentes, não se misturam', async () => {
    const clinics = Array.from(
      { length: 30 },
      (_, i) => `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`,
    );

    const seen = await Promise.all(
      clinics.map((clinic) =>
        runAsClinic(clinic, async () => {
          await sleep(Math.floor(Math.random() * 10));
          return (await gucsOf(prisma)).clinicId;
        }),
      ),
    );

    expect(seen).toEqual(clinics);
  });

  it('sem contexto, recusa antes de ir ao banco', async () => {
    const callback = jest.fn();

    await expect(readGucs(prisma)).rejects.toBeInstanceOf(
      MissingRlsContextError,
    );
    await expect(prisma.$transaction(callback)).rejects.toBeInstanceOf(
      MissingRlsContextError,
    );
    await expect(prisma.$executeRaw`SELECT 1`).rejects.toBeInstanceOf(
      MissingRlsContextError,
    );
    expect(callback).not.toHaveBeenCalled();
  });
});

/** Faz o papel do guard de login: grava no contexto o que vem nos cabeçalhos. */
@Injectable()
class HeaderIdentityGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const header = (name: string): string | undefined => {
      const value = request.headers[name];
      return typeof value === 'string' ? value : undefined;
    };
    // O guard já consulta o banco com o contexto da requisição, ainda vazio.
    const [before] = await readGucs(this.prisma);
    if (before.userId !== null || before.clinicId !== null) return false;
    setRequestIdentity({
      userId: header('x-user'),
      clinicId: header('x-clinic'),
      platformRole: header('x-role') as StaffRole | undefined,
      ...(header('x-support') && {
        support: supportOf(header('x-support') as string),
      }),
    });
    return true;
  }
}

@Controller('gucs')
@UseGuards(HeaderIdentityGuard)
class GucsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async read() {
    await sleep(Math.floor(Math.random() * 10));
    return gucsOf(this.prisma);
  }

  @Post()
  async write(@Body() body: { id: string }) {
    return { gucs: await gucsOf(this.prisma), id: body.id };
  }
}

@Module({
  imports: [PrismaModule],
  controllers: [GucsController],
  providers: [HeaderIdentityGuard],
})
class GucsModule {}

describe('proxy do RLS nas requisições HTTP', () => {
  const originalUrl = process.env.DATABASE_URL;
  let app: NestFastifyApplication;
  let base: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = testAppRoleUrl();
    const moduleRef = await Test.createTestingModule({
      imports: [GucsModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
      { logger: false },
    );
    configureApp(app);
    await app.listen(0, '127.0.0.1');
    base = `${await app.getUrl()}/api/gucs`;
  });

  afterAll(async () => {
    await app.close();
    process.env.DATABASE_URL = originalUrl;
  });

  it('sem ninguém logado, o banco recebe os GUCs vazios', async () => {
    const res = await fetch(base);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(NO_GUCS);
  });

  it('o que o guard grava chega ao banco, também numa requisição com corpo', async () => {
    const res = await fetch(base, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-user': USER_A,
        'x-clinic': CLINIC_A,
        'x-role': 'SUPER_ADMIN',
        'x-support': SUPPORT_A,
      },
      body: JSON.stringify({ id: 'corpo-1', texto: 'x'.repeat(200_000) }),
    });

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({
      gucs: {
        userId: USER_A,
        clinicId: CLINIC_A,
        platformRole: 'SUPER_ADMIN',
        supportAccess: true,
      },
      id: 'corpo-1',
    });
  });

  it('requisições ao mesmo tempo levam cada uma a sua clínica ao banco', async () => {
    const clinics = Array.from(
      { length: 20 },
      (_, i) => `${String(i).padStart(8, '0')}-1111-4111-8111-111111111111`,
    );

    const seen = await Promise.all(
      clinics.map(async (clinic) => {
        const res = await fetch(base, { headers: { 'x-clinic': clinic } });
        return ((await res.json()) as { clinicId: string }).clinicId;
      }),
    );

    expect(seen).toEqual(clinics);
  });
});
