import { Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { currentRequestContext } from '../../common/context/request-context';
import type { PrismaService } from '../../prisma/prisma.service';
import {
  FLUSH_INTERVAL_MS,
  MAX_PENDING,
  RateLimitHitsService,
} from './rate-limit-hits.service';

const refusal = {
  rule: 'geral',
  method: 'GET',
  route: '/api/agenda',
  subject: 'ip:203.0.113.7',
};

describe('RateLimitHitsService', () => {
  const executeRaw = jest.fn<Promise<number>, [Prisma.Sql]>();
  let service: RateLimitHitsService;
  let warn: jest.SpiedFunction<Logger['warn']>;

  beforeEach(() => {
    executeRaw.mockReset().mockResolvedValue(1);
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    service = new RateLimitHitsService({
      $executeRaw: executeRaw,
    } as unknown as PrismaService);
  });

  afterEach(() => {
    jest.useRealTimers();
    warn.mockRestore();
  });

  const values = (call = 0) => executeRaw.mock.calls[call][0].values;

  it('sem recusas, não vai ao banco', async () => {
    await service.flush();

    expect(executeRaw).not.toHaveBeenCalled();
  });

  it('soma as recusas da mesma hora numa linha, como o sistema', async () => {
    let role: string | undefined;
    executeRaw.mockImplementation(() => {
      role = currentRequestContext()?.platformRole;
      return Promise.resolve(1);
    });
    const last = new Date('2026-12-21T14:50:00.000Z');
    service.note(refusal, new Date('2026-12-21T14:10:00.000Z'));
    service.note(refusal, last);

    await service.flush();

    expect(role).toBe('SYSTEM');
    expect(values()).toEqual([
      new Date('2026-12-21T14:00:00.000Z'),
      'geral',
      'GET',
      '/api/agenda',
      'ip:203.0.113.7',
      2,
      last,
    ]);
  });

  it('separa por hora, rota e quem pede, e não grava duas vezes', async () => {
    service.note(refusal, new Date('2026-12-21T14:59:00.000Z'));
    service.note(refusal, new Date('2026-12-21T15:00:00.000Z'));
    service.note({ ...refusal, route: '/api/x' }, new Date(0));
    service.note({ ...refusal, subject: 'user:1' }, new Date(0));

    await service.flush();
    await service.flush();

    expect(executeRaw).toHaveBeenCalledTimes(1);
    expect(values()).toHaveLength(4 * 7);
  });

  it('com o banco fora, avisa sem lançar e soma na próxima vez', async () => {
    const at = new Date('2026-12-21T14:10:00.000Z');
    executeRaw.mockRejectedValueOnce(new Error('sem banco'));
    service.note(refusal, at);

    await expect(service.flush()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    service.note(refusal, at);
    await service.flush();

    expect(values(1)[5]).toBe(2);
  });

  it('grava em partes e para na memória ao chegar no teto', async () => {
    for (let i = 0; i < MAX_PENDING + 50; i += 1) {
      service.note({ ...refusal, subject: `ip:${i}` }, new Date(0));
    }

    await service.flush();

    const rows = executeRaw.mock.calls.reduce(
      (sum, [sql]) => sum + sql.values.length / 7,
      0,
    );
    expect(executeRaw.mock.calls.length).toBeGreaterThan(1);
    expect(rows).toBe(MAX_PENDING);
  });

  it('grava sozinho de tempos em tempos', async () => {
    jest.useFakeTimers();
    service.onModuleInit();
    service.note(refusal);

    await jest.advanceTimersByTimeAsync(FLUSH_INTERVAL_MS);
    expect(executeRaw).toHaveBeenCalledTimes(1);

    await service.onModuleDestroy();
    service.note(refusal);
    await jest.advanceTimersByTimeAsync(FLUSH_INTERVAL_MS * 2);
    expect(executeRaw).toHaveBeenCalledTimes(1);
  });

  it('no desligamento, grava também o que chegou durante uma gravação', async () => {
    let finish: (rows: number) => void = () => undefined;
    executeRaw.mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    );
    service.note(refusal);
    const running = service.flush();
    service.note({ ...refusal, subject: 'ip:outro' });

    const closing = service.onModuleDestroy();
    finish(1);
    await Promise.all([running, closing]);

    expect(executeRaw).toHaveBeenCalledTimes(2);
    expect(values(1)[4]).toBe('ip:outro');
  });
});
