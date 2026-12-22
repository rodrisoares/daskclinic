/**
 * `setupFiles` do Jest de integração (`jest.int.config.mjs`). Resolve a URL do
 * banco de teste a partir do `.env`, com as travas de `test-database.ts`,
 * antes de qualquer import da API, e troca a DATABASE_URL e a DIRECT_URL por
 * ela: um PrismaService criado por engano também cai no `daskclinic_test`,
 * nunca no banco do `.env`.
 */
import { resolve } from 'node:path';
import { loadEnvFile } from '../../config/env-file';
import { TEST_AUTH_ENV } from '../api/test-api';
import { resolveTestDatabaseUrl } from './test-database';

loadEnvFile(resolve(__dirname, '..', '..', '..', '.env'));

const url = resolveTestDatabaseUrl(process.env);
process.env.TEST_DATABASE_URL = url;
process.env.DATABASE_URL = url;
process.env.DIRECT_URL = url;
Object.assign(process.env, TEST_AUTH_ENV);
