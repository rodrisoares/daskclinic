import { createApp } from './app.factory';
import { resolvePort } from './config/port';

async function bootstrap(): Promise<void> {
  const port = resolvePort(process.env.PORT);
  const app = await createApp();
  // Sem `host`, o Fastify escuta só em localhost: a primeira versão roda
  // apenas na máquina de quem desenvolve ou testa.
  await app.listen(port);
}

void bootstrap();
