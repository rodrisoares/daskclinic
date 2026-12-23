import { Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { currentRequestContext } from '../../common/context/request-context';
import { resetAppVersionCache } from '../../config/app-version';
import type { PrismaService } from '../../prisma/prisma.service';
import {
  ErrorLogService,
  hourStart,
  normalizeEndpoint,
} from './error-log.service';

describe('normalizeEndpoint', () => {
  it('troca os ids por :id e tira a query string', () => {
    expect(
      normalizeEndpoint(
        '/api/pacientes/0f8c2a6e-4b1d-4c3a-9e2f-123456789abc/fotos/42?x=1',
      ),
    ).toBe('/api/pacientes/:id/fotos/:id');
  });

  it('mantém os números que não são um trecho inteiro do caminho', () => {
    expect(normalizeEndpoint('/api/relatorios/2026-12')).toBe(
      '/api/relatorios/2026-12',
    );
    expect(normalizeEndpoint('/api/v2/itens')).toBe('/api/v2/itens');
  });

  it('corta no tamanho da coluna', () => {
    expect(normalizeEndpoint(`/api/${'a'.repeat(400)}`)).toHaveLength(300);
  });
});

describe('hourStart', () => {
  it('o começo da hora, em UTC', () => {
    expect(hourStart(new Date('2026-12-21T14:59:59.999Z')).toISOString()).toBe(
      '2026-12-21T14:00:00.000Z',
    );
  });
});

describe('ErrorLogService.record', () => {
  const executeRaw = jest.fn<Promise<number>, [Prisma.Sql]>();
  const prisma = { $executeRaw: executeRaw } as unknown as PrismaService;
  const service = new ErrorLogService(prisma);
  const at = new Date('2026-12-21T14:25:00.000Z');
  let warn: jest.SpyInstance;

  beforeEach(() => {
    executeRaw.mockReset();
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    process.env.APP_VERSION = 'v-teste';
    resetAppVersionCache();
  });

  afterEach(() => {
    warn.mockRestore();
    delete process.env.APP_VERSION;
    resetAppVersionCache();
  });

  /** Os valores da instrução, na ordem em que entram no SQL. */
  const valuesOf = (call: number) => executeRaw.mock.calls[call][0].values;

  it('um erro sem texto também é gravado', async () => {
    executeRaw.mockResolvedValue(1);
    await service.record(
      { method: 'GET', endpoint: '/api/x', statusCode: 500, message: '' },
      at,
    );
    expect(valuesOf(0)).toContain('unknown');
  });

  it('grava como o sistema, numa instrução só', async () => {
    let context: unknown;
    executeRaw.mockImplementation(() => {
      context = currentRequestContext();
      return Promise.resolve(1);
    });

    await service.record(
      {
        method: 'get',
        endpoint: '/api/pacientes/0f8c2a6e-4b1d-4c3a-9e2f-123456789abc',
        statusCode: 500,
        message: 'falhou para ana@x.com',
        stack: 'Error: falhou para ana@x.com\n    at x (a.ts:1:1)',
        userId: '00000001-0000-4000-8000-000000000000',
        clinicId: '00000002-0000-4000-8000-000000000000',
        requestId: 'pedido-1',
      },
      at,
    );

    expect(executeRaw).toHaveBeenCalledTimes(1);
    expect(context).toEqual({ kind: 'system', platformRole: 'SYSTEM' });
    const sql = executeRaw.mock.calls[0][0].sql;
    expect(sql).toContain('INSERT INTO "ErrorLog"');
    expect(sql).toContain('INSERT INTO "ErrorLogHourly"');
    expect(sql).toContain('INSERT INTO "ErrorLogUser"');
    const values = valuesOf(0);
    expect(values).toEqual(
      expect.arrayContaining([
        'GET',
        '/api/pacientes/:id',
        500,
        'falhou para [email]',
        'Error: falhou para [email]\n    at x (a.ts:1:1)',
        'v-teste',
        'pedido-1',
        at,
        new Date('2026-12-21T14:00:00.000Z'),
        '00000001-0000-4000-8000-000000000000',
        '00000002-0000-4000-8000-000000000000',
      ]),
    );
    expect(JSON.stringify(values)).not.toContain('ana@x.com');
  });

  it('o hash é da mensagem já sem os dados pessoais: e-mails diferentes somam juntos', async () => {
    executeRaw.mockResolvedValue(1);
    const base = { method: 'GET', endpoint: '/api/x', statusCode: 500 };

    await service.record({ ...base, message: 'falhou para ana@x.com' }, at);
    await service.record({ ...base, message: 'falhou para bia@y.com' }, at);

    const hashOf = (call: number) =>
      valuesOf(call).find(
        (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v),
      );
    expect(hashOf(0)).toBeDefined();
    expect(hashOf(0)).toBe(hashOf(1));
  });

  it('corta a mensagem, o stack e o ID nos tetos das colunas', async () => {
    executeRaw.mockResolvedValue(1);

    await service.record(
      {
        method: 'DELETE-LONGO',
        endpoint: '/api/x',
        statusCode: 500,
        message: 'erro '.repeat(120),
        stack: 'linha '.repeat(1600),
        requestId: 'r'.repeat(80),
      },
      at,
    );

    const values = valuesOf(0);
    expect(values).toContain('DELETE-L');
    expect(values).toContain('erro '.repeat(100));
    expect(values).toContain('linha '.repeat(1600).slice(0, 8000));
    expect(values).toContain('r'.repeat(64));
  });

  it('sem usuário, sem clínica e sem stack: vazios', async () => {
    executeRaw.mockResolvedValue(1);

    await service.record(
      { method: 'GET', endpoint: '/api/x', statusCode: 500, message: '' },
      at,
    );

    const values = valuesOf(0);
    expect(values).toContain('unknown');
    expect(values.filter((v) => v === null).length).toBeGreaterThanOrEqual(4);
  });

  it('nunca lança: a falha vira um aviso no log, sem dados pessoais', async () => {
    executeRaw.mockRejectedValue(new Error('sem conexão para ana@x.com'));

    await expect(
      service.record(
        { method: 'GET', endpoint: '/api/x', statusCode: 500, message: 'x' },
        at,
      ),
    ).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledWith(
      'Não foi possível gravar o erro no registro de erros: sem conexão para [email]',
    );
  });
});
