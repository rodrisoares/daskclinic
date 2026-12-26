import type { Prisma } from '@prisma/client';
import { SERVICE_COLORS } from '../services/services.dto';
import { takesSeat } from '../team/seats';

/**
 * Deixa o perfil profissional como o vínculo manda. Vem depois de toda mudança
 * que dá ou tira a agenda de alguém, na mesma transação. Quem a ganha pela
 * primeira vez começa com a grade vazia, sem serviços e fora do link. Quem a
 * perde guarda tudo, e ao voltar encontra tudo como estava.
 */
export async function syncAgendaProfile(
  tx: Prisma.TransactionClient,
  clinicId: string,
  who: { id: string } | { userId: string },
): Promise<void> {
  const member = await tx.clinicMember.findFirst({
    where: { ...who, clinicId },
    select: {
      ...{ id: true, role: true, alsoAttends: true, isActive: true },
      user: { select: { name: true } },
    },
  });
  if (!member) return;
  const isActive = member.isActive && takesSeat(member);
  const mine = { clinicId, memberId: member.id };
  const profile = await tx.professionalProfile.findFirst({
    where: mine,
    select: { id: true },
  });
  if (profile) {
    await tx.professionalProfile.updateMany({
      where: { ...mine, isActive: !isActive },
      data: { isActive },
    });
    return;
  }
  if (!isActive) return;
  await tx.professionalProfile.create({
    data: {
      ...{ ...mine, displayName: member.user.name },
      color: await freeColor(tx, clinicId),
    },
    select: { id: true },
  });
}

/** A primeira cor livre entre quem tem agenda. Sem nenhuma, a menos usada. */
export async function freeColor(
  tx: Prisma.TransactionClient,
  clinicId: string,
): Promise<string> {
  const used = (
    await tx.professionalProfile.findMany({
      where: { clinicId, isActive: true },
      select: { color: true },
    })
  ).map(({ color }) => color);
  const uses = (color: string) => used.filter((one) => one === color).length;
  return SERVICE_COLORS.reduce((best, color) =>
    uses(color) < uses(best) ? color : best,
  );
}
