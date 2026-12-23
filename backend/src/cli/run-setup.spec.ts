import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { Client } from 'pg';
import { authConfigProblems } from '../config/auth-config';
import { applyAppRole } from '../database/apply-app-role';
import { missingSecrets } from '../config/secrets';
import { runMigrations } from '../database/run-migrations';
import {
  COMPOSE_DATABASE,
  COMPOSE_DEFAULT_PORT,
  COMPOSE_PASSWORD,
  composeUrls,
  fillEnvExample,
  runSetup,
  waitForDatabase,
} from './run-setup';

jest.mock('../database/apply-app-role');
jest.mock('../database/run-migrations');

const BACKEND = resolve(__dirname, '..', '..');
const example = readFileSync(join(BACKEND, '.env.example'), 'utf8');
const failure = (code: string) => Object.assign(new Error(code), { code });

let root: string;
let backendRoot: string;
let connect: jest.SpyInstance;
const log = jest.fn<void, [string]>();
const wait = { waitMs: 200, retryMs: 1 };
const setup = (env = {}) => runSetup({ backendRoot, env, log, wait });
const envFile = () => readFileSync(join(backendRoot, '.env'), 'utf8');

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'daskclinic-setup-'));
  backendRoot = join(root, 'backend');
  mkdirSync(backendRoot);
  writeFileSync(join(backendRoot, '.env.example'), example);
  log.mockReset();
  jest.mocked(applyAppRole).mockReset().mockResolvedValue('papel criado.');
  jest.mocked(runMigrations).mockReset();
  connect = jest.spyOn(Client.prototype, 'connect') as jest.SpyInstance;
  connect.mockResolvedValue(undefined);
  const end = jest.spyOn(Client.prototype, 'end') as jest.SpyInstance;
  end.mockResolvedValue(undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

it('o banco, a senha e a porta são os do docker-compose.yml', () => {
  const compose = readFileSync(
    join(BACKEND, '..', 'docker-compose.yml'),
    'utf8',
  );
  expect(compose).toContain(`POSTGRES_DB: ${COMPOSE_DATABASE}\n`);
  expect(compose).toContain(`POSTGRES_PASSWORD: ${COMPOSE_PASSWORD}\n`);
  expect(compose).toContain(
    `'127.0.0.1:\${DB_PORT:-${COMPOSE_DEFAULT_PORT}}:5432'`,
  );
});

describe('fillEnvExample', () => {
  it('troca só as duas URLs', () => {
    const filled = parseEnv(
      fillEnvExample(example, composeUrls('5432', 'x$&')),
    );
    expect(filled).toEqual({
      ...parseEnv(example),
      DATABASE_URL: 'postgresql://daskclinic_app:x$&@localhost:5432/daskclinic',
      DIRECT_URL: 'postgresql://postgres:postgres@localhost:5432/daskclinic',
    });
  });

  it('recusa um exemplo sem as linhas', () => {
    expect(() => fillEnvExample('PORT=1', composeUrls('5432'))).toThrow(
      'DATABASE_URL=',
    );
  });
});

describe('runSetup sem .env', () => {
  it('cria o .env, o papel e as tabelas, sem mostrar as senhas', async () => {
    await setup();

    const env = parseEnv(envFile());
    const password = new URL(env.DATABASE_URL as string).password;
    expect(password).toHaveLength(32);
    expect(authConfigProblems(env)).toEqual([]);
    expect(applyAppRole).toHaveBeenCalledWith({
      DATABASE_URL: env.DATABASE_URL,
      DIRECT_URL: env.DIRECT_URL,
    });
    expect(runMigrations).toHaveBeenCalledWith(env.DIRECT_URL);
    for (const secret of [password, env.JWT_SECRET]) {
      expect(log.mock.calls.join()).not.toContain(secret);
    }
  });

  it('cada máquina ganha uma senha', () => {
    expect(composeUrls('5432').DATABASE_URL).not.toBe(
      composeUrls('5432').DATABASE_URL,
    );
  });

  it.each([
    ['do .env da raiz', 'DB_PORT=5434\n', {}, '5434'],
    [
      'do ambiente, que vale mais',
      'DB_PORT=5434\n',
      { DB_PORT: '5435' },
      '5435',
    ],
  ])('usa a porta %s', async (_name, content, env, port) => {
    writeFileSync(join(root, '.env'), content);
    await setup(env);
    expect(envFile()).toContain(`@localhost:${port}/daskclinic`);
  });

  it.each(['abc', '0', '70000', '5434/x'])(
    'recusa a porta %s',
    async (port) => {
      await expect(setup({ DB_PORT: port })).rejects.toThrow(
        'DB_PORT inválida',
      );
    },
  );

  it('sem conexão, não deixa um .env para trás', async () => {
    connect.mockRejectedValue(failure('28P01'));

    await expect(setup()).rejects.toThrow(/outro PostgreSQL nesta porta/);
    expect(envFile).toThrow('ENOENT');
    expect(applyAppRole).not.toHaveBeenCalled();
  });
});

describe('runSetup com .env', () => {
  const mine =
    'DATABASE_URL=postgresql://daskclinic_app:a@db:5555/x\nDIRECT_URL=postgresql://postgres:b@db:5555/x\n';

  it('usa o arquivo sem mudar nada nele', async () => {
    writeFileSync(join(backendRoot, '.env'), mine);
    await setup({ DB_PORT: '5434' });

    expect(envFile()).toBe(mine);
    // As chaves do login faltam, e o arquivo é da pessoa: só avisa.
    expect(log.mock.calls.join()).toContain(
      'falta JWT_SECRET e TWO_FACTOR_ENCRYPTION_KEY',
    );
    expect(runMigrations).toHaveBeenCalledWith(
      'postgresql://postgres:b@db:5555/x',
    );
  });

  it('com tudo preenchido e sem a porta, não pede nada e usa a 5432', async () => {
    const urls = {
      DATABASE_URL: 'postgresql://daskclinic_app:x@localhost/daskclinic',
      DIRECT_URL: 'postgresql://postgres:x@localhost/daskclinic',
    };
    writeFileSync(
      join(backendRoot, '.env'),
      fillEnvExample(example, { ...urls, ...missingSecrets({}) }),
    );
    await setup();
    const lines = log.mock.calls.join('\n');
    expect(lines).toContain('em localhost:5432.');
    expect(lines).not.toContain('atenção');
  });

  it('sem a DIRECT_URL, diz o que falta', async () => {
    writeFileSync(join(backendRoot, '.env'), 'PORT=3002\n');
    await expect(setup()).rejects.toThrow('não tem a DIRECT_URL');
  });
});

describe('waitForDatabase', () => {
  const url = 'postgresql://postgres:segredo@localhost:5432/daskclinic';

  it('com o banco no ar, não espera nem escreve nada', async () => {
    const print = jest.spyOn(console, 'log').mockReturnValue();
    await waitForDatabase('postgresql://localhost/x');
    expect(connect).toHaveBeenCalledTimes(1);
    expect(print).not.toHaveBeenCalled();
  });

  it('tenta de novo enquanto o banco sobe', async () => {
    connect
      .mockRejectedValueOnce(failure('ECONNREFUSED'))
      .mockRejectedValueOnce(new Error('Connection terminated unexpectedly'))
      .mockRejectedValueOnce(failure('57P03'));
    await waitForDatabase(url, { ...wait, log });

    expect(connect).toHaveBeenCalledTimes(4);
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('desiste no prazo e diz como subir o banco', async () => {
    connect.mockRejectedValue(failure('ECONNREFUSED'));
    const error: Error = await waitForDatabase(url, { ...wait, log }).then(
      () => new Error('não falhou'),
      (err: Error) => err,
    );
    expect(error.message).toContain('docker compose up -d --wait');
    expect(error.message).not.toContain('segredo');
  });
});
