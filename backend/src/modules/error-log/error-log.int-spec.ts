import { Controller, Get, Logger, Param } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { Client } from 'pg';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { AppModule } from '../../app.module';
import {
  runAsClinic,
  runAsSystem,
  runAsUser,
} from '../../common/context/request-context';
import { Public } from '../../common/access/access.decorators';
import { describeException } from '../../common/errors/describe-exception';
import { resetAppVersionCache } from '../../config/app-version';
import { PrismaService } from '../../prisma/prisma.service';
import { testAppRoleUrl } from '../../test/integration/test-database';
import { connectTestClient } from '../../test/integration/test-pg';
import { HealthService } from '../health/health.service';
import { ErrorLogService } from './error-log.service';

const USER = '00000001-0000-4000-8000-000000000000';
const CLINIC = '00000002-0000-4000-8000-000000000000';
const OTHER_CLINIC = '00000003-0000-4000-8000-000000000000';

/**
 * O registro de erros, a sessão em UTC e a saúde contra o banco de teste, com
 * o papel dos testes, sujeito ao RLS, como a API.
 */
describe('registro de erros no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  let admin: Client;
  let prisma: PrismaService;
  let service: ErrorLogService;

  beforeAll(async () => {
    admin = await connectTestClient();
    process.env.DATABASE_URL = testAppRoleUrl();
    prisma = new PrismaService();
    await prisma.onModuleInit();
    service = new ErrorLogService(prisma);
  });

  beforeEach(async () => {
    // O superusuário passa por cima do RLS; o CASCADE leva as outras duas.
    await admin.query('TRUNCATE "ErrorLog" CASCADE');
  });

  afterAll(async () => {
    await admin.query('TRUNCATE "ErrorLog" CASCADE');
    await prisma.$disconnect();
    await admin.end();
    process.env.DATABASE_URL = originalUrl;
  });

  /** As linhas de uma tabela, lidas pelo superusuário, com as datas em texto. */
  async function rows(sql: string): Promise<Record<string, unknown>[]> {
    return (await admin.query<Record<string, unknown>>(sql)).rows;
  }

  const base = {
    method: 'GET',
    endpoint: '/api/agenda',
    statusCode: 500,
    message: 'falhou',
  };

  it('o mesmo erro soma numa linha só, por hora e por pessoa', async () => {
    const at = new Date('2026-12-21T14:10:00.000Z');
    const later = new Date('2026-12-21T14:50:00.000Z');
    const nextHour = new Date('2026-12-21T15:05:00.000Z');

    await service.record(
      { ...base, userId: USER, clinicId: CLINIC, requestId: 'r1' },
      at,
    );
    await service.record(
      { ...base, userId: USER, clinicId: CLINIC, requestId: 'r2' },
      later,
    );
    await service.record(
      { ...base, userId: USER, clinicId: OTHER_CLINIC },
      nextHour,
    );
    await service.record({ ...base }, nextHour);

    expect(
      await rows(`SELECT count, "firstSeenAt"::text AS first,
        "lastSeenAt"::text AS last, "lastRequestId", status::text
        FROM "ErrorLog"`),
    ).toEqual([
      {
        count: 4,
        first: '2026-12-21 14:10:00',
        last: '2026-12-21 15:05:00',
        lastRequestId: 'r2',
        status: 'OPEN',
      },
    ]);
    expect(
      await rows(`SELECT hour::text, count FROM "ErrorLogHourly"
        ORDER BY hour`),
    ).toEqual([
      { hour: '2026-12-21 14:00:00', count: 2 },
      { hour: '2026-12-21 15:00:00', count: 2 },
    ]);
    expect(
      await rows(`SELECT "clinicId", count, "lastSeenAt"::text AS last
        FROM "ErrorLogUser" ORDER BY "clinicId" COLLATE "C"`),
    ).toEqual([
      { clinicId: CLINIC, count: 2, last: '2026-12-21 14:50:00' },
      { clinicId: OTHER_CLINIC, count: 1, last: '2026-12-21 15:05:00' },
    ]);
  });

  it('a mesma pessoa fora de uma clínica soma numa linha (clínica vazia)', async () => {
    await service.record({ ...base, userId: USER });
    await service.record({ ...base, userId: USER });

    expect(
      await rows(`SELECT "userId", "clinicId", count FROM "ErrorLogUser"`),
    ).toEqual([{ userId: USER, clinicId: null, count: 2 }]);
  });

  it('mensagens e rotas diferentes ficam em linhas à parte', async () => {
    await service.record({ ...base });
    await service.record({ ...base, message: 'outra falha' });
    await service.record({ ...base, method: 'POST' });
    await service.record({
      ...base,
      endpoint: '/api/pacientes/0f8c2a6e-4b1d-4c3a-9e2f-123456789abc',
    });
    await service.record({
      ...base,
      endpoint: '/api/pacientes/1a2b3c4d-4b1d-4c3a-9e2f-123456789abc',
    });

    expect(
      await rows(`SELECT method, endpoint, message, count FROM "ErrorLog"
        ORDER BY method COLLATE "C", endpoint COLLATE "C", message COLLATE "C"`),
    ).toEqual([
      { method: 'GET', endpoint: '/api/agenda', message: 'falhou', count: 1 },
      {
        method: 'GET',
        endpoint: '/api/agenda',
        message: 'outra falha',
        count: 1,
      },
      {
        method: 'GET',
        endpoint: '/api/pacientes/:id',
        message: 'falhou',
        count: 2,
      },
      { method: 'POST', endpoint: '/api/agenda', message: 'falhou', count: 1 },
    ]);
  });

  it('o erro resolvido que volta é reaberto, com a hora e a versão', async () => {
    const withVersion = (version: string) => {
      process.env.APP_VERSION = version;
      resetAppVersionCache();
    };
    try {
      withVersion('v1');
      await service.record({ ...base }, new Date('2026-12-21T10:00:00.000Z'));
      await admin.query(
        `UPDATE "ErrorLog" SET status = 'RESOLVED', "resolvedAt" = now()`,
      );

      withVersion('v2');
      await service.record({ ...base }, new Date('2026-12-21T11:00:00.000Z'));
    } finally {
      delete process.env.APP_VERSION;
      resetAppVersionCache();
    }

    expect(
      await rows(`SELECT status::text, "resolvedAt", "reopenedAt"::text AS
        reopened, "firstSeenVersion", "lastSeenVersion", "reopenedVersion",
        count FROM "ErrorLog"`),
    ).toEqual([
      {
        status: 'OPEN',
        resolvedAt: null,
        reopened: '2026-12-21 11:00:00',
        firstSeenVersion: 'v1',
        lastSeenVersion: 'v2',
        reopenedVersion: 'v2',
        count: 2,
      },
    ]);
  });

  it('a falha ao gravar não chega a quem chamou', async () => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    try {
      // O status acima do INTEGER força o erro do banco.
      await expect(
        service.record({ ...base, statusCode: 2 ** 40 }),
      ).resolves.toBeUndefined();

      expect(warn).toHaveBeenCalledTimes(1);
      expect(await rows(`SELECT id FROM "ErrorLog"`)).toEqual([]);
    } finally {
      warn.mockRestore();
    }
  });

  describe('RLS: só a plataforma lê', () => {
    beforeEach(async () => {
      await service.record({ ...base, userId: USER, clinicId: CLINIC });
    });

    it('o sistema lê as três tabelas', async () => {
      const counts = await runAsSystem(() =>
        Promise.all([
          prisma.errorLog.count(),
          prisma.errorLogHourly.count(),
          prisma.errorLogUser.count(),
        ]),
      );

      expect(counts).toEqual([1, 1, 1]);
    });

    it('a clínica, mesmo a atingida, não vê nada', async () => {
      const counts = await runAsClinic(CLINIC, () =>
        Promise.all([
          prisma.errorLog.count(),
          prisma.errorLogHourly.count(),
          prisma.errorLogUser.count(),
        ]),
      );

      expect(counts).toEqual([0, 0, 0]);
    });

    it('a pessoa atingida não vê nada', async () => {
      await expect(
        runAsUser(USER, () => prisma.errorLogUser.count()),
      ).resolves.toBe(0);
    });

    it('a clínica não grava', async () => {
      await expect(
        runAsClinic(CLINIC, () =>
          prisma.errorLog.create({
            data: {
              method: 'GET',
              endpoint: '/api/x',
              statusCode: 500,
              message: 'x',
              messageHash: 'x',
            },
          }),
        ),
      ).rejects.toThrow();
      expect(await rows(`SELECT id FROM "ErrorLog"`)).toHaveLength(1);
    });
  });

  describe('datas em UTC', () => {
    it('a sessão da API no banco está em UTC', async () => {
      const result = await runAsSystem(
        () => prisma.$queryRaw<{ TimeZone: string }[]>`SHOW timezone`,
      );

      expect(result).toEqual([{ TimeZone: 'UTC' }]);
    });

    it('o padrão CURRENT_TIMESTAMP grava e volta a hora certa', async () => {
      const created = await runAsSystem(() =>
        prisma.errorLog.create({
          data: {
            method: 'GET',
            endpoint: '/api/hora',
            statusCode: 500,
            message: 'x',
            messageHash: 'x',
          },
        }),
      );

      // Num banco fora de UTC, sem a sessão em UTC, a diferença seria de horas.
      expect(Math.abs(created.firstSeenAt.getTime() - Date.now())).toBeLessThan(
        60_000,
      );
      const [row] = await rows(`SELECT abs(extract(epoch FROM
        "firstSeenAt" - (now() AT TIME ZONE 'UTC')))::int AS drift
        FROM "ErrorLog"`);
      expect(row.drift).toBeLessThan(60);
    });

    it('a data enviada pelo Prisma volta igual', async () => {
      const at = new Date('2026-12-21T23:30:00.000Z');
      await runAsSystem(() =>
        prisma.errorLog.create({
          data: {
            method: 'GET',
            endpoint: '/api/hora',
            statusCode: 500,
            message: 'x',
            messageHash: 'x',
            firstSeenAt: at,
            lastSeenAt: at,
          },
        }),
      );

      const found = await runAsSystem(() => prisma.errorLog.findFirstOrThrow());
      expect(found.lastSeenAt.toISOString()).toBe(at.toISOString());
      expect(
        await rows(`SELECT "lastSeenAt"::text AS t FROM "ErrorLog"`),
      ).toEqual([{ t: '2026-12-21 23:30:00' }]);
    });
  });

  it('o registro repetido vira 409 com os campos, no formato do Prisma 7', async () => {
    const data = {
      method: 'GET',
      endpoint: '/api/dup',
      statusCode: 500,
      message: 'x',
      messageHash: 'x',
    };
    await runAsSystem(() => prisma.errorLog.create({ data }));

    const error = await runAsSystem(() =>
      prisma.errorLog.create({ data }),
    ).catch((err: unknown) => err);
    const described = describeException(error);

    expect(described).toMatchObject({
      status: 409,
      code: 'ALREADY_EXISTS',
      unexpected: false,
    });
    expect(described.details).toEqual({
      fields: {
        method: ['Já existe um registro com este valor.'],
        endpoint: ['Já existe um registro com este valor.'],
        statusCode: ['Já existe um registro com este valor.'],
        messageHash: ['Já existe um registro com este valor.'],
      },
    });
  });

  describe('saúde', () => {
    it('o banco de teste responde', async () => {
      await expect(new HealthService(prisma).database()).resolves.toBe('up');
    });

    it('o banco fora do ar: down, sem lançar', async () => {
      const url = new URL(testAppRoleUrl());
      url.port = '1';
      process.env.DATABASE_URL = url.toString();
      const offline = new PrismaService();
      const warn = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      try {
        await expect(new HealthService(offline).database()).resolves.toBe(
          'down',
        );
      } finally {
        warn.mockRestore();
        await offline.$disconnect();
        process.env.DATABASE_URL = testAppRoleUrl();
      }
    });
  });
});

@Public()
@Controller('quebra')
class BrokenController {
  @Get(':id')
  broken(@Param('id') id: string): never {
    throw new Error(`falhou no item ${id} para ana@x.com`);
  }
}

/** A API inteira: o erro inesperado de uma rota chega ao banco. */
describe('API com o registro de erros', () => {
  const originalUrl = process.env.DATABASE_URL;
  let admin: Client;
  let app: NestFastifyApplication;
  let logError: jest.SpiedFunction<Logger['error']>;

  beforeAll(async () => {
    admin = await connectTestClient();
    await admin.query('TRUNCATE "ErrorLog" CASCADE');
    process.env.DATABASE_URL = testAppRoleUrl();
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [BrokenController],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false },
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
    await admin.query('TRUNCATE "ErrorLog" CASCADE');
    await admin.end();
    logError.mockRestore();
    process.env.DATABASE_URL = originalUrl;
  });

  /** A gravação não espera a resposta: espera a linha aparecer. */
  async function waitForCount(expected: number): Promise<void> {
    for (let i = 0; i < 50; i += 1) {
      const { rows } = await admin.query<{ count: number }>(
        'SELECT coalesce(sum(count), 0)::int AS count FROM "ErrorLog"',
      );
      if (rows[0].count >= expected) return;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error(`O registro de erros não chegou a ${expected}.`);
  }

  it('GET /api/health no banco de verdade: 200', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });

    expect(res.statusCode).toBe(200);
    expect(res.json<{ status: string }>().status).toBe('ok');
  });

  it('o 500 de uma rota vai para o registro, agrupado e sem dados pessoais', async () => {
    const first = await app.inject({ method: 'GET', url: '/api/quebra/1' });
    await app.inject({ method: 'GET', url: '/api/quebra/2?cpf=12345678900' });

    expect(first.statusCode).toBe(500);
    await waitForCount(2);
    const { rows } = await admin.query<Record<string, unknown>>(
      `SELECT method, endpoint, "statusCode", message, count,
        "lastRequestId", stack LIKE '%ana@x.com%' AS "stackHasEmail"
       FROM "ErrorLog"`,
    );
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.endpoint)).toEqual([
      '/api/quebra/:id',
      '/api/quebra/:id',
    ]);
    expect(rows.map((r) => r.message).sort()).toEqual([
      'falhou no item 1 para [email]',
      'falhou no item 2 para [email]',
    ]);
    expect(rows.every((r) => r.stackHasEmail === false)).toBe(true);
    expect(rows.map((r) => r.lastRequestId)).toContain(
      first.headers['x-request-id'],
    );
  });

  it('o 404 não vai para o registro', async () => {
    await admin.query('TRUNCATE "ErrorLog" CASCADE');

    await app.inject({ method: 'GET', url: '/api/nao-existe' });
    await app.inject({ method: 'GET', url: '/api/quebra/3' });
    await waitForCount(1);

    const { rows } = await admin.query<{ statusCode: number }>(
      'SELECT "statusCode" FROM "ErrorLog"',
    );
    expect(rows).toEqual([{ statusCode: 500 }]);
  });
});
