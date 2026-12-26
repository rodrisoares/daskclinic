import type { Prisma } from '@prisma/client';
import { INITIAL_TAGS } from '../patients/initial-tags';
import { INITIAL_CATEGORIES } from '../services/initial-categories';

/** Segunda a sexta, das 8h às 18h. */
export const INITIAL_HOURS = [1, 2, 3, 4, 5].map((weekday) => ({
  ...{ weekday, opensAt: '08:00', closesAt: '18:00' },
}));

/**
 * O que toda clínica nova já tem: os parâmetros no padrão, o horário de
 * funcionamento, as categorias de serviços e as etiquetas dos pacientes. Só a própria clínica grava estas
 * tabelas, então a transação passa a ser dela até o `AuditService.record()`,
 * que vem depois e devolve o contexto.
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
  await tx.serviceCategory.createMany({
    data: INITIAL_CATEGORIES.map((category) => ({ clinicId, ...category })),
  });
  await tx.patientTag.createMany({
    data: INITIAL_TAGS.map((name) => ({ clinicId, name })),
  });
}
