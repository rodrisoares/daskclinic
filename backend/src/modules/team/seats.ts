import type { ClinicRole, Prisma } from '@prisma/client';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';

/** Ocupa vaga quem tem agenda: profissionais e donos que atendem. */
export const takesSeat = (person: {
  role: ClinicRole;
  alsoAttends: boolean;
}): boolean =>
  person.role === 'PROFESSIONAL' ||
  (person.role === 'OWNER' && person.alsoAttends);

const WITH_SCHEDULE = [
  { role: 'PROFESSIONAL' },
  { role: 'OWNER', alsoAttends: true },
] satisfies Prisma.ClinicMemberWhereInput[];

/** As vagas em uso. Um convite pendente segura a dele até vencer. */
export async function countUsedSeats(
  tx: Prisma.TransactionClient,
  clinicId: string,
): Promise<number> {
  const members = await tx.clinicMember.count({
    where: { clinicId, isActive: true, OR: WITH_SCHEDULE },
  });
  const invites = await tx.clinicInvite.count({
    where: {
      clinicId,
      status: 'PENDING',
      expiresAt: { gt: new Date() },
      OR: WITH_SCHEDULE,
    },
  });
  return members + invites;
}

/**
 * As vagas contratadas, com a assinatura presa até o fim da transação: duas
 * mudanças na equipe da mesma clínica passam uma por vez, e a última vaga não
 * vai para duas pessoas.
 */
export async function lockSeats(
  tx: Prisma.TransactionClient,
  clinicId: string,
): Promise<number> {
  await tx.$queryRaw`SELECT 1 AS locked FROM "Subscription" WHERE "clinicId" = ${clinicId} FOR UPDATE`;
  const { seats } = await tx.subscription.findUniqueOrThrow({
    where: { clinicId },
    select: { seats: true },
  });
  return seats;
}

/** Só com a assinatura já presa pelo `lockSeats()`. */
export async function assertFreeSeat(
  tx: Prisma.TransactionClient,
  clinicId: string,
  seats: number,
): Promise<void> {
  const used = await countUsedSeats(tx, clinicId);
  if (used < seats) return;
  throw new DomainException({
    code: ErrorCode.NO_FREE_SEAT,
    message: `Sem vaga livre: ${used} de ${seats} em uso.`,
    details: { used, seats },
  });
}

export interface SeatPrices {
  baseMonthlyCents: number;
  seatMonthlyCents: number;
  semiannualDiscountPct: number;
  annualDiscountPct: number;
}

/** O valor do plano por mês. O desconto do ciclo vale só no valor base. */
export function monthlyCents(
  prices: SeatPrices,
  cycle: 'MONTHLY' | 'SEMIANNUAL' | 'ANNUAL',
  seats: number,
): number {
  const discount = {
    MONTHLY: 0,
    SEMIANNUAL: prices.semiannualDiscountPct,
    ANNUAL: prices.annualDiscountPct,
  }[cycle];
  return (
    Math.round((prices.baseMonthlyCents * (100 - discount)) / 100) +
    prices.seatMonthlyCents * (seats - 1)
  );
}
