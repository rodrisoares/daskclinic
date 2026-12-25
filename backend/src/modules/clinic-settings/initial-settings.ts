import type { Prisma } from '@prisma/client';

/** Segunda a sexta, das 8h às 18h. */
export const INITIAL_HOURS = [1, 2, 3, 4, 5].map((weekday) => ({
  ...{ weekday, opensAt: '08:00', closesAt: '18:00' },
}));

/**
 * O que toda clínica nova já tem: os parâmetros no padrão e o horário de
 * funcionamento. Só a própria clínica grava estas tabelas, então a transação
 * passa a ser dela até o `AuditService.record()`, que vem depois e devolve o
 * contexto.
 */
export async function createInitialSettings(
  tx: Prisma.TransactionClient,
  clinicId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT set_config('app.clinic_id', ${clinicId}, true)`;
  await tx.clinicSettings.create({
    data: { clinicId },
    select: { clinicId: true },
  });
  await tx.businessHours.createMany({
    data: INITIAL_HOURS.map((hours) => ({ clinicId, ...hours })),
  });
}
