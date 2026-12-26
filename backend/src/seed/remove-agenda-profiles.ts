import type { Prisma } from '@prisma/client';

/** Apaga os perfis destes vínculos, para uma parte do seed apagar os vínculos. */
export async function removeAgendaProfiles(
  tx: Prisma.TransactionClient,
  member: Prisma.ClinicMemberWhereInput,
): Promise<void> {
  const where = { professional: { member } };
  await tx.workSchedule.deleteMany({ where });
  await tx.professionalService.deleteMany({ where });
  await tx.professionalProfile.deleteMany({ where: { member } });
}
