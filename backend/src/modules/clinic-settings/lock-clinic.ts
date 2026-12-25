import type { Prisma } from '@prisma/client';

/**
 * Prende a clínica até o fim da transação: duas mudanças nas configurações da
 * mesma clínica passam uma por vez, e o antes da auditoria é o certo.
 */
export async function lockClinic(
  tx: Prisma.TransactionClient,
  clinicId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT 1 AS locked FROM "Clinic" WHERE id = ${clinicId} FOR UPDATE`;
}
