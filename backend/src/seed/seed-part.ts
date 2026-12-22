import type { Prisma } from '@prisma/client';

export interface SeedContext {
  /**
   * A transação do seed inteiro. Entra como o superusuário da DIRECT_URL, que
   * passa por cima do RLS: cada linha leva o `clinicId` certo à mão.
   */
  tx: Prisma.TransactionClient;
  /** A hora do seed. As datas dos exemplos são contadas a partir dela. */
  now: Date;
}

/**
 * Os dados de exemplo de um assunto (contas, pacientes, agenda). Rodar de novo
 * volta os exemplos ao original e não toca no que a pessoa cadastrou: cada
 * linha é gravada com `upsert`, pelo `seedId()`, e nada é apagado em massa.
 */
export interface SeedPart {
  /** O assunto, em português, como aparece no terminal. */
  name: string;
  /** Grava os exemplos e devolve quantas linhas gravou. */
  run(context: SeedContext): Promise<number>;
}
