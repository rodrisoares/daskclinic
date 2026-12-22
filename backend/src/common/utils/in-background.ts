import type { Logger } from '@nestjs/common';

const running = new Set<Promise<unknown>>();

/** Espera o que está em segundo plano. Um teste a usa antes de limpar o banco. */
export async function backgroundDone(): Promise<void> {
  while (running.size > 0) await Promise.all(running);
}

/**
 * Roda uma tarefa sem segurar a resposta. A falha vai para o log: ela não pode
 * derrubar a API nem o pedido que a começou.
 */
export function inBackground(
  logger: Logger,
  what: string,
  task: () => Promise<unknown>,
): void {
  const work = Promise.resolve()
    .then(task)
    .catch((err: unknown) => {
      logger.error(
        `Falha em segundo plano (${what}).`,
        err instanceof Error ? err.stack : String(err),
      );
    })
    .finally(() => running.delete(work));
  running.add(work);
}
