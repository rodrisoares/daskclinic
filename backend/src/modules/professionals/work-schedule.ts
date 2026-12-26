import type { Prisma } from '@prisma/client';
import { fieldError } from '../../common/errors/field-error';
import {
  assertWeek,
  type Period,
  shownPeriods,
  sortPeriods,
  type Week,
  weekOf,
} from '../clinic-settings/hours-rules';

type Tx = Prisma.TransactionClient;
type Day = { weekday: number; periods: readonly Period[] };

const periodsOf = (week: readonly Day[], weekday: number) =>
  week.find((day) => day.weekday === weekday)?.periods ?? [];

/** O horário de funcionamento, o limite de toda grade. */
export const clinicWeek = async (tx: Tx, clinicId: string): Promise<Week> =>
  weekOf(await tx.businessHours.findMany({ where: { clinicId } }));

/** Cada período da grade cabe inteiro num período da clínica. */
export function assertSchedule(
  week: readonly Day[],
  clinic: readonly Day[],
): void {
  assertWeek(week);
  week.forEach(({ weekday, periods }, i) => {
    const open = periodsOf(clinic, weekday);
    const fits = periods.every((period) =>
      open.some(
        ({ opensAt, closesAt }) =>
          opensAt <= period.opensAt && period.closesAt <= closesAt,
      ),
    );
    if (!fits) {
      throw fieldError(`week.${i}.periods`, 'Fora do horário da clínica.');
    }
  });
}

/** O que os dois têm em comum. */
export const commonPeriods = (
  some: readonly Period[],
  others: readonly Period[],
): Period[] =>
  sortPeriods(
    some.flatMap((a) =>
      others
        .map((b) => ({
          opensAt: a.opensAt > b.opensAt ? a.opensAt : b.opensAt,
          closesAt: a.closesAt < b.closesAt ? a.closesAt : b.closesAt,
        }))
        .filter(({ opensAt, closesAt }) => opensAt < closesAt),
    ),
  );

/** Grava os dias que mudaram e devolve o antes e o depois de cada um. */
export async function saveDays(
  tx: Tx,
  { clinicId, professionalId }: { clinicId: string; professionalId: string },
  current: readonly Day[],
  next: readonly Day[],
): Promise<Prisma.InputJsonObject> {
  const changed: Record<string, Prisma.InputJsonObject> = {};
  for (const { weekday, ...day } of next) {
    const periods = sortPeriods(day.periods);
    const from = shownPeriods(periodsOf(current, weekday));
    const to = shownPeriods(periods);
    if (from.join() === to.join()) continue;
    const where = { clinicId, professionalId, weekday };
    await tx.workSchedule.deleteMany({ where });
    if (periods.length > 0) {
      await tx.workSchedule.createMany({
        data: periods.map((period) => ({ ...where, ...period })),
      });
    }
    changed[weekday] = { from, to };
  }
  return changed;
}

/**
 * Corta de vez, nestes dias, a parte das grades que ficou fora do horário da
 * clínica, também a de quem está sem agenda agora. Devolve quem perdeu o quê.
 */
export async function cutSchedules(
  tx: Tx,
  clinicId: string,
  weekdays: readonly number[],
): Promise<Prisma.InputJsonObject[]> {
  if (weekdays.length === 0) return [];
  const clinic = await clinicWeek(tx, clinicId);
  const rows = await tx.workSchedule.findMany({
    where: { clinicId, weekday: { in: [...weekdays] } },
  });
  if (rows.length === 0) return [];
  const people = await tx.professionalProfile.findMany({
    where: { clinicId, id: { in: rows.map((row) => row.professionalId) } },
    orderBy: { displayName: 'asc' },
    select: { id: true, displayName: true },
  });
  const lost: Prisma.InputJsonObject[] = [];
  for (const { id: professionalId, displayName: name } of people) {
    const current = weekOf(
      rows.filter((row) => row.professionalId === professionalId),
    ).filter(({ weekday }) => weekdays.includes(weekday));
    const next = current.map(({ weekday, periods }) => ({
      weekday,
      periods: commonPeriods(periods, periodsOf(clinic, weekday)),
    }));
    const week = await saveDays(
      ...([tx, { clinicId, professionalId }, current, next] as const),
    );
    if (Object.keys(week).length > 0) lost.push({ name, week });
  }
  return lost;
}
