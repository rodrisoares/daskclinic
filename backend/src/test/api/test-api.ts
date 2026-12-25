/**
 * API de teste: a API de verdade, num processo à parte, na porta 3012 e no
 * banco `daskclinic_test`. Serve de dois jeitos:
 * - `npm run start:test` a deixa no ar, para testar pelo navegador sem tocar
 *   no banco de desenvolvimento;
 * - `test-api.int-spec.ts` a sobe, testa pela rede e a desliga.
 *
 * A compilação vai para `node_modules/.cache/`, nunca para a `dist/`, de onde
 * o servidor de desenvolvimento pode estar rodando.
 */
import { type ChildProcess, fork, spawnSync } from 'node:child_process';
import { connect } from 'node:net';
import { join, resolve } from 'node:path';
import { resolvePort } from '../../config/port';
import {
  assertTestDatabaseUrl,
  withTestAppRole,
} from '../integration/test-database';

const BACKEND_ROOT = resolve(__dirname, '..', '..', '..');

/**
 * O login da API de teste. As chaves são fixas e só valem aqui. O Resend e o
 * captcha ficam desligados, mesmo com as chaves no `.env`: um teste não manda
 * e-mail de verdade. Os e-mails saem no terminal.
 */
export const TEST_AUTH_ENV = {
  JWT_SECRET: 'chave-dos-testes-que-nao-vale-em-outro-lugar',
  JWT_SECRET_PREVIOUS: '',
  TWO_FACTOR_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  BCRYPT_ROUNDS: '4',
  RESEND_API_KEY: '',
  RESEND_WEBHOOK_SECRET: '',
  TURNSTILE_SECRET_KEY: '',
  /** Os testes nunca gravam na pasta de arquivos do desenvolvimento. */
  UPLOADS_DIR: join(BACKEND_ROOT, 'node_modules', '.cache', 'test-uploads'),
};

type Env = Record<string, string | undefined>;

export const DEFAULT_TEST_API_PORT = 3012;
/** O front de teste, que a API de teste aceita no CORS. */
export const DEFAULT_TEST_CORS_ORIGIN = 'http://localhost:5183';

export const TEST_API_BUILD_DIR = join(
  BACKEND_ROOT,
  'node_modules',
  '.cache',
  'test-api',
);

const START_TIMEOUT_MS = 30_000;
const STOP_TIMEOUT_MS = 15_000;
const POLL_INTERVAL_MS = 100;
const PORT_CHECK_TIMEOUT_MS = 3_000;

/**
 * Roda no processo da API antes do `main.js`. No Windows, um sinal mandado de
 * outro processo o encerra na hora, sem o desligamento do Nest. Por isso o
 * pedido chega por mensagem e vira o mesmo SIGTERM lá dentro. Se quem subiu a
 * API morrer, ela também desliga, e a porta não fica presa.
 */
const SHUTDOWN_HOOK = `
const stop = () => {
  if (!process.emit('SIGTERM', 'SIGTERM')) process.exit(1);
};
process.once('message', stop);
process.once('disconnect', stop);
`;

/** A porta da API de teste: `TEST_API_PORT`, ou 3012. */
export function testApiPort(env: Env = process.env): number {
  const value = env.TEST_API_PORT?.trim();
  if (!value) return DEFAULT_TEST_API_PORT;
  try {
    return resolvePort(value);
  } catch {
    throw new Error(
      `TEST_API_PORT inválida: "${value}". Use um número inteiro entre 1 e 65535.`,
    );
  }
}

/**
 * O ambiente da API de teste. As URLs do banco, a porta e o CORS são trocados
 * sempre: os do `.env` são os de desenvolvimento. O resto segue igual.
 */
export function testApiEnv(testDatabaseUrl: string, env: Env): Env {
  assertTestDatabaseUrl(testDatabaseUrl);
  const origin = env.TEST_CORS_ORIGIN?.trim() || DEFAULT_TEST_CORS_ORIGIN;
  return {
    ...env,
    ...TEST_AUTH_ENV,
    PORT: String(testApiPort(env)),
    DATABASE_URL: withTestAppRole(testDatabaseUrl),
    DIRECT_URL: testDatabaseUrl,
    CORS_ORIGIN: origin,
    APP_URL: origin.split(',')[0].trim(),
  };
}

/** Alguém atende nesta porta, no IPv4 ou no IPv6 da máquina? */
export async function isPortInUse(port: number): Promise<boolean> {
  const answers = await Promise.all(
    ['127.0.0.1', '::1'].map(
      (host) =>
        new Promise<boolean>((done) => {
          const socket = connect({ host, port });
          const finish = (used: boolean) => {
            socket.destroy();
            done(used);
          };
          socket.setTimeout(PORT_CHECK_TIMEOUT_MS, () => finish(false));
          socket.once('connect', () => finish(true));
          socket.once('error', () => finish(false));
        }),
    ),
  );
  return answers.includes(true);
}

/**
 * Recusa uma porta ocupada: os pedidos iriam para outra API, talvez a de
 * desenvolvimento.
 */
export async function assertPortFree(port: number): Promise<void> {
  if (await isPortInUse(port)) {
    throw new Error(
      `A porta ${port} já está ocupada. Encerre quem a usa ou escolha outra na TEST_API_PORT.`,
    );
  }
}

/** Compila a API para a pasta de cache. Só refaz o que mudou. */
export function buildTestApi(): void {
  const result = spawnSync(
    process.execPath,
    [
      require.resolve('typescript/lib/tsc.js', { paths: [BACKEND_ROOT] }),
      '-p',
      'tsconfig.build.json',
      '--noEmitOnError',
      '--declaration',
      'false',
      '--outDir',
      TEST_API_BUILD_DIR,
      '--tsBuildInfoFile',
      join(TEST_API_BUILD_DIR, 'build.tsbuildinfo'),
    ],
    { cwd: BACKEND_ROOT, encoding: 'utf8' },
  );
  if (result.status !== 0) {
    throw new Error(
      `A API de teste não compilou:\n${result.stdout ?? ''}${result.stderr ?? ''}${result.error?.message ?? ''}`,
    );
  }
}

export interface TestApi {
  url: string;
  child: ChildProcess;
  /** Termina quando o processo da API acaba, por qualquer motivo. */
  exited: Promise<void>;
  /** O que a API escreveu até agora. Vazio com `output: 'inherit'`. */
  logs: () => string;
  /** Pede o desligamento normal e espera o processo acabar. */
  stop: () => Promise<void>;
}

/** Sobe a API já compilada, numa porta livre, e espera ela atender. */
export async function startTestApi(
  env: Env,
  output: 'pipe' | 'inherit' = 'pipe',
): Promise<TestApi> {
  const port = resolvePort(env.PORT);
  await assertPortFree(port);

  const child = fork(join(TEST_API_BUILD_DIR, 'main.js'), [], {
    cwd: BACKEND_ROOT,
    env,
    execArgv: [
      '--import',
      `data:text/javascript,${encodeURIComponent(SHUTDOWN_HOOK)}`,
    ],
    stdio: ['ignore', output, output, 'ipc'],
  });
  let logs = '';
  const collect = (chunk: Buffer) => {
    logs += chunk.toString('utf8');
  };
  child.stdout?.on('data', collect);
  child.stderr?.on('data', collect);

  let running = true;
  const exited = new Promise<void>((done) => {
    const finish = () => {
      running = false;
      done();
    };
    // O `close` vem depois de a saída inteira ter sido lida.
    child.once('close', finish);
    child.once('error', finish);
  });

  const stop = async () => {
    if (!running) return;
    if (child.connected) child.send('shutdown');
    const timer = setTimeout(() => child.kill('SIGKILL'), STOP_TIMEOUT_MS);
    await exited;
    clearTimeout(timer);
    if (child.signalCode === 'SIGKILL') {
      throw new Error(
        `A API de teste não desligou em ${STOP_TIMEOUT_MS / 1000} s e foi encerrada à força.`,
      );
    }
  };

  const url = `http://localhost:${port}`;
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (!(await answers(`${url}/api/health/live`))) {
    if (!running) {
      throw new Error(`A API de teste não subiu.\n${logs}`.trim());
    }
    if (Date.now() > deadline) {
      await stop();
      throw new Error(
        `A API de teste não respondeu em ${START_TIMEOUT_MS / 1000} s.\n${logs}`.trim(),
      );
    }
    await new Promise((done) => setTimeout(done, POLL_INTERVAL_MS));
  }
  return { url, child, exited, logs: () => logs, stop };
}

async function answers(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2_000) });
    await res.arrayBuffer();
    return res.ok;
  } catch {
    return false;
  }
}
