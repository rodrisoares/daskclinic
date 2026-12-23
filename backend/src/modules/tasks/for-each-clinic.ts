import type { Logger } from '@nestjs/common';
import { runAsClinic, runAsSystem } from '../../common/context/request-context';
import type { PrismaService } from '../../prisma/prisma.service';

/**
 * Lê a lista de clínicas como SYSTEM e trata uma de cada vez, só com o acesso
 * dela. O erro numa clínica não impede as outras, mas a tarefa termina como
 * falha.
 */
export async function forEachClinic(
  prisma: PrismaService,
  logger: Logger,
  handle: (clinicId: string) => Promise<void>,
): Promise<number> {
  const clinics = await runAsSystem(() =>
    prisma.clinic.findMany({ select: { id: true }, orderBy: { id: 'asc' } }),
  );
  let failed = 0;
  for (const { id } of clinics) {
    try {
      await runAsClinic(id, () => handle(id));
    } catch (err: unknown) {
      failed += 1;
      logger.error(
        `Falha na clínica ${id}.`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }
  if (failed > 0) {
    throw new Error(
      `Falha em ${failed} de ${clinics.length} clínicas. O log diz quais.`,
    );
  }
  return clinics.length;
}
