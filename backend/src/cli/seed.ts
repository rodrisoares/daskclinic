/** `npm run seed`: grava os dados de exemplo no banco. Ver `run-seed.ts`. */
import { resolve } from 'node:path';
import { loadEnvFile } from '../config/env-file';
import { runSeed } from '../seed/run-seed';

loadEnvFile(resolve(__dirname, '..', '..', '.env'));
runSeed({
  url: process.env.DIRECT_URL,
  log: (message) => console.log(`[seed] ${message}`),
}).catch((err: unknown) => {
  // Só a mensagem: o objeto do erro pode trazer a URL do banco, com a senha.
  console.error(`[seed] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
