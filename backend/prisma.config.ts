import { defineConfig } from 'prisma/config';
import { loadEnvFile } from './src/config/env-file';

// O `.env` não passa por cima do que já está no ambiente: o preparo do banco
// de teste chama o Prisma com as URLs do `daskclinic_test` e elas valem.
loadEnvFile();

export default defineConfig({
  schema: 'src/prisma/schema.prisma',
  migrations: {
    path: 'src/prisma/migrations',
  },
  datasource: {
    // O CLI do Prisma (migrate, status) cria e muda tabelas, então entra como
    // o superusuário, pela DIRECT_URL. A API usa a DATABASE_URL, com o papel
    // da aplicação, sem superusuário nem BYPASSRLS.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  },
});
