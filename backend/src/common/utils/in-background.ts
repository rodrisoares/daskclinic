import type { Logger } from '@nestjs/common';

/**
 * Roda uma tarefa sem segurar a resposta. A falha vai para o log: ela não pode
 * derrubar a API nem o pedido que a começou.
 */
export function inBackground(
  logger: Logger,
  what: string,
  task: () => Promise<unknown>,
): void {
  void Promise.resolve()
    .then(task)
    .catch((err: unknown) => {
      logger.error(
        `Falha em segundo plano (${what}).`,
        err instanceof Error ? err.stack : String(err),
      );
    });
}
