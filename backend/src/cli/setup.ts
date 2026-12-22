/** `npm run setup`: prepara o `.env` e o banco. Ver `run-setup.ts`. */
import { resolve } from 'node:path';
import { runSetup } from './run-setup';

runSetup({
  backendRoot: resolve(__dirname, '..', '..'),
  log: (message) => console.log(`[setup] ${message}`),
}).catch((err: unknown) => {
  console.error(`[setup] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
