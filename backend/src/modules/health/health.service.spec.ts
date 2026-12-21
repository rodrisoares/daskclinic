import { Logger } from '@nestjs/common';
import { currentRequestContext } from '../../common/context/request-context';
import type { PrismaService } from '../../prisma/prisma.service';
import {
  DB_CHECK_CACHE_MS,
  DB_CHECK_TIMEOUT_MS,
  DEFAULT_HEAP_LIMIT_MB,
  HealthService,
  heapLimitMb,
} from './health.service';

const MB = 1024 * 1024;

describe('heapLimitMb', () => {
  it('usa o HEALTH_HEAP_LIMIT_MB válido, senão o padrão', () => {
    expect(heapLimitMb({ HEALTH_HEAP_LIMIT_MB: '512' })).toBe(512);
    expect(heapLimitMb({})).toBe(DEFAULT_HEAP_LIMIT_MB);
    expect(heapLimitMb({ HEALTH_HEAP_LIMIT_MB: 'x' })).toBe(1024);
  });
});

describe('HealthService', () => {
  const queryRaw = jest.fn();
  let service: HealthService;
  let warn: jest.SpyInstance;
  let log: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-21T12:00:00.000Z') });
    queryRaw.mockReset();
    service = new HealthService({
      $queryRaw: queryRaw,
    } as unknown as PrismaService);
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    log = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    warn.mockRestore();
    log.mockRestore();
  });

  it('o banco responde: up, consultado como o sistema', async () => {
    let context: unknown;
    queryRaw.mockImplementation(() => {
      context = currentRequestContext();
      return Promise.resolve([{ '?column?': 1 }]);
    });

    await expect(service.database()).resolves.toBe('up');
    expect(context).toEqual({ kind: 'system', platformRole: 'SYSTEM' });
  });

  it('o banco recusa: down, e o aviso vai para o log uma vez só', async () => {
    queryRaw.mockRejectedValue(new Error('ECONNREFUSED'));

    await expect(service.database()).resolves.toBe('down');
    jest.advanceTimersByTime(DB_CHECK_CACHE_MS);
    await expect(service.database()).resolves.toBe('down');

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      'O banco de dados não respondeu à conferência de saúde.',
    );
  });

  it('o erro lançado na hora, antes da promessa, também conta como fora', async () => {
    queryRaw.mockImplementation(() => {
      throw new Error('quebrou antes da consulta');
    });

    await expect(service.database()).resolves.toBe('down');
  });

  it('o banco que demora mais que o teto conta como fora', async () => {
    queryRaw.mockReturnValue(new Promise(() => undefined));

    const status = service.database();
    await jest.advanceTimersByTimeAsync(DB_CHECK_TIMEOUT_MS);

    await expect(status).resolves.toBe('down');
  });

  it('o banco que volta: up, com o aviso no log', async () => {
    queryRaw.mockRejectedValueOnce(new Error('fora'));
    await service.database();
    jest.advanceTimersByTime(DB_CHECK_CACHE_MS);
    queryRaw.mockResolvedValue([]);

    await expect(service.database()).resolves.toBe('up');
    expect(log).toHaveBeenCalledWith('O banco de dados voltou a responder.');
  });

  it('uma consulta por vez, e o resultado vale alguns segundos', async () => {
    queryRaw.mockResolvedValue([]);

    await Promise.all([
      service.database(),
      service.database(),
      service.database(),
    ]);
    jest.advanceTimersByTime(DB_CHECK_CACHE_MS - 1);
    await service.database();
    expect(queryRaw).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(1);
    await service.database();
    expect(queryRaw).toHaveBeenCalledTimes(2);
  });

  it('a memória acima do teto conta como fora', () => {
    expect(service.memory(10 * MB)).toBe('up');
    expect(service.memory(DEFAULT_HEAP_LIMIT_MB * MB)).toBe('up');
    expect(service.memory(DEFAULT_HEAP_LIMIT_MB * MB + 1)).toBe('down');
  });

  it('o relatório junta os dois, sem números', async () => {
    queryRaw.mockResolvedValue([]);

    await expect(service.report()).resolves.toEqual({
      status: 'ok',
      checks: { database: { status: 'up' }, memory: { status: 'up' } },
    });
  });
});
