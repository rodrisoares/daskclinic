import { spawnSync } from 'node:child_process';
import { runMigrations } from './run-migrations';

jest.mock('node:child_process');
const spawn = jest.mocked(spawnSync);
const exit = (status: number | null) =>
  spawn.mockReturnValue({ status } as ReturnType<typeof spawnSync>);

it('aplica as migrations no banco da URL recebida, e não no do .env', () => {
  exit(0);
  runMigrations('postgresql://dono@localhost/teste');
  const [, args, options] = spawn.mock.calls[0];
  expect(args?.slice(1)).toEqual(['migrate', 'deploy']);
  expect(options?.env).toMatchObject({
    DATABASE_URL: 'postgresql://dono@localhost/teste',
    DIRECT_URL: 'postgresql://dono@localhost/teste',
  });
});

it.each([1, null])('a falha do Prisma (%p) para o comando', (status) => {
  exit(status);
  expect(() => runMigrations('postgresql://x')).toThrow(
    `prisma migrate deploy falhou (código ${String(status)}).`,
  );
});
