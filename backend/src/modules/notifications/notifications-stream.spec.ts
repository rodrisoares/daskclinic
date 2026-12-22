import { EventEmitter } from 'node:events';
import type { MessageEvent } from '@nestjs/common';
import { NotificationListener } from './notification-listener';
import {
  BURST_MS,
  NotificationsStreamService,
  PING_EVERY_MS,
  STREAM_TTL_MS,
} from './notifications-stream.service';

const clients: FakeClient[] = [];
let failConnect = false;
class FakeClient extends EventEmitter {
  connect = jest.fn(() =>
    failConnect ? Promise.reject(new Error('fora')) : Promise.resolve(),
  );
  query = jest.fn(() => Promise.resolve());
  end = jest.fn(() => Promise.resolve());
  constructor() {
    super();
    clients.push(this);
  }
}
jest.mock('pg', () => ({
  ...jest.requireActual<object>('pg'),
  Client: function Client() {
    return new FakeClient();
  },
}));

const url = process.env.DATABASE_URL;
let listener: NotificationListener;
let streams: NotificationsStreamService;
beforeEach(() => {
  jest.useFakeTimers();
  process.env.DATABASE_URL = 'postgresql://a:b@localhost:5432/c';
  clients.length = 0;
  failConnect = false;
  listener = new NotificationListener();
  jest
    .spyOn(
      (listener as unknown as { logger: { warn: () => void } }).logger,
      'warn',
    )
    .mockImplementation();
  streams = new NotificationsStreamService(listener);
});
afterEach(async () => {
  streams.onModuleDestroy();
  await listener.onApplicationShutdown();
  jest.useRealTimers();
  process.env.DATABASE_URL = url;
});

const tick = (ms = 0) => jest.advanceTimersByTimeAsync(ms);
function watch(userId: string) {
  const seen: string[] = [];
  let done = false;
  const subscription = streams.stream(userId).subscribe({
    next: ({ type, data }: MessageEvent) =>
      seen.push(type === 'status' ? `status ${JSON.stringify(data)}` : type!),
    complete: () => (done = true),
  });
  return { seen, subscription, isDone: () => done };
}

it('avisa só a dona do sino, e junta a rajada num aviso só', async () => {
  const ana = watch('ana');
  const bia = watch('bia');
  await tick();
  expect(clients).toHaveLength(1);
  expect(clients[0].query).toHaveBeenCalledWith('LISTEN notification_changed');
  for (let i = 0; i < 5; i += 1) {
    clients[0].emit('notification', { payload: 'ana' });
  }
  await tick(BURST_MS);
  expect(ana.seen).toEqual([
    'status {"live":false}',
    'status {"live":true}',
    'changed',
  ]);
  expect(bia.seen).not.toContain('changed');
});

it('ignora um aviso do banco sem dizer de quem é', async () => {
  const { seen } = watch('ana');
  await tick();
  clients[0].emit('notification', {});
  await tick(BURST_MS);
  expect(seen).not.toContain('changed');
});

it('a conexão que cai antes de escutar não conta como no ar', async () => {
  const { seen } = watch('ana');
  clients[0].emit('end');
  await tick();
  expect(seen).not.toContain('status {"live":true}');
});

it('dá sinal de vida e fecha depois de 10 minutos', async () => {
  const { seen, isDone } = watch('ana');
  await tick(PING_EVERY_MS);
  expect(seen.at(-1)).toBe('ping');
  await tick(STREAM_TTL_MS);
  expect(isDone()).toBe(true);
  expect(streams.open).toBe(0);
});

it('a conexão que cai avisa e volta sozinha', async () => {
  const { seen } = watch('ana');
  await tick();
  clients[0].emit('error', new Error('caiu'));
  clients[0].emit('end');
  expect(seen.at(-1)).toBe('status {"live":false}');
  await tick(1_000);
  expect(clients).toHaveLength(2);
  expect(seen.at(-1)).toBe('status {"live":true}');
});

it('com o banco fora, espera cada vez mais, até 1 minuto', async () => {
  failConnect = true;
  watch('ana');
  await tick();
  await tick(1_000);
  expect(clients).toHaveLength(2);
  await tick(1_999);
  expect(clients).toHaveLength(2);
  await tick(1);
  expect(clients).toHaveLength(3);
  await tick(10 * 60_000);
  const before = clients.length;
  await tick(60_000);
  expect(clients.length).toBe(before + 1);
});

it('desligar a API fecha as conexões e não tenta de novo', async () => {
  const { isDone } = watch('ana');
  await tick();
  streams.onModuleDestroy();
  await listener.onApplicationShutdown();
  expect(isDone()).toBe(true);
  expect(clients[0].end).toHaveBeenCalled();
  clients[0].emit('end');
  await tick(60_000);
  expect(clients).toHaveLength(1);
});
