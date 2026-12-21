import { Logger } from '@nestjs/common';
import { createApp } from './app.factory';
import { loadEnvFile } from './config/env-file';
import { resolvePort } from './config/port';
import { requireDatabaseUrl } from './prisma/prisma.service';

async function bootstrap(): Promise<void> {
  loadEnvFile();
  const port = resolvePort(process.env.PORT);
  requireDatabaseUrl();
  // Sem o `abortOnError`, um erro na subida encerraria o processo com abort,
  // sem passar pela mensagem abaixo.
  const app = await createApp({ abortOnError: false });
  app.enableShutdownHooks();
  // Sem `host`, o Fastify escuta só em localhost: a primeira versão roda
  // apenas na máquina de quem desenvolve ou testa.
  await app.listen(port);
}

bootstrap().catch((err: unknown) => {
  // Só a mensagem: o objeto do erro pode trazer a URL do banco, com a senha.
  new Logger('Subida').error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
