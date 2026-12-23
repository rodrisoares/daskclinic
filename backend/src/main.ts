import { Logger } from '@nestjs/common';
import { createApp } from './app.factory';
import { validateEnv } from './config/env.validation';
import { loadEnvFile } from './config/env-file';
import { applyAppTimeZone } from './config/timezone';
import { TaskRunner } from './modules/tasks/task-runner';

async function bootstrap(): Promise<void> {
  loadEnvFile();
  // Confere o ambiente inteiro antes de qualquer conexão: um `.env` errado
  // derruba a subida com a lista de todos os problemas.
  const config = validateEnv();
  applyAppTimeZone();
  // Sem o `abortOnError`, um erro na subida encerraria o processo com abort,
  // sem passar pela mensagem abaixo.
  const app = await createApp({ abortOnError: false });
  app.enableShutdownHooks();
  // Sem `host`, o Fastify escuta só em localhost: a primeira versão roda
  // apenas na máquina de quem desenvolve ou testa.
  await app.listen(config.port);
  app.get(TaskRunner).start();
}

bootstrap().catch((err: unknown) => {
  // Com o `bufferLogs`, o log da subida fica guardado até a API ficar
  // pronta. O `flush()` escreve o que ficou guardado, e a mensagem abaixo
  // sai na hora.
  Logger.flush();
  // Só a mensagem: o objeto do erro pode trazer a URL do banco, com a senha.
  new Logger('Subida').error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
