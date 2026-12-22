/**
 * `npm run start:test`: deixa a API de teste no ar até o Ctrl+C. O banco
 * `daskclinic_test` é preparado antes, pelo `test:int:db`, e recebe aqui os
 * dados de exemplo.
 */
import { resolve } from 'node:path';
import { loadEnvFile } from '../../config/env-file';
import { runSeed } from '../../seed/run-seed';
import {
  TEST_DATABASE_NAME,
  resolveTestDatabaseUrl,
} from '../integration/test-database';
import {
  TEST_AUTH_ENV,
  assertPortFree,
  buildTestApi,
  startTestApi,
  testApiEnv,
  testApiPort,
} from './test-api';

async function main(): Promise<void> {
  loadEnvFile(resolve(__dirname, '..', '..', '..', '.env'));
  const url = resolveTestDatabaseUrl(process.env);
  const env = testApiEnv(url, process.env);

  // Antes do seed e de compilar, para não mexer nos dados nem nos arquivos de
  // uma API no ar.
  await assertPortFree(testApiPort());
  // O segredo do 2FA dos exemplos é cifrado com a chave que a API vai usar.
  Object.assign(process.env, TEST_AUTH_ENV);
  await runSeed({ url, log: (message) => console.log(`[seed] ${message}`) });
  console.log('[test-api] compilando');
  buildTestApi();
  const api = await startTestApi(env, 'inherit');
  console.log(
    `[test-api] no ar em ${api.url}/api, no banco ${TEST_DATABASE_NAME}, para o front em ${env.CORS_ORIGIN}`,
  );

  let stopping = false;
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      if (stopping) return;
      stopping = true;
      // No Ctrl+C, o terminal avisa os dois processos. O pedido repetido não
      // atrapalha o desligamento.
      api.stop().catch(fail);
    });
  }
  await api.exited;
  if (!stopping) fail('a API de teste parou sozinha');
  console.log('[test-api] desligada');
}

function fail(err: unknown): never {
  // Só a mensagem: o objeto do erro pode trazer a URL do banco, com a senha.
  console.error(
    `[test-api] ${err instanceof Error ? err.message : String(err)}`,
  );
  process.exit(1);
}

main().catch(fail);
