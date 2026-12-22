/**
 * `npm run db:role`: cria ou atualiza o papel da API no PostgreSQL, com a
 * senha que está na DATABASE_URL, e dá a ele as permissões do banco. Depois de
 * trocar a senha no `.env`, basta rodar de novo.
 */
import { loadEnvFile } from '../config/env-file';
import { applyAppRole } from '../database/apply-app-role';

loadEnvFile();
applyAppRole(process.env).then(
  (done) => console.log(`[db:role] ${done}`),
  (err: unknown) => {
    console.error(
      `[db:role] ${err instanceof Error ? err.message : String(err)}`,
    );
    process.exit(1);
  },
);
