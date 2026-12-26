import { Injectable } from '@nestjs/common';
import type { ClinicClosure, LocalHolidayScope, Prisma } from '@prisma/client';
import { runAsClinic } from '../../common/context/request-context';
import { fieldError } from '../../common/errors/field-error';
import { ErrorCode } from '../../common/errors/error-codes';
import { byName } from '../../common/utils/by-name';
import { localDate } from '../../common/utils/zoned-time';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { cutSchedules } from '../professionals/work-schedule';
import { activeMembership } from '../team/team-access';
import type { UpdateClinicHoursDto } from './clinic-settings.dto';
import {
  assertHours,
  dayBefore,
  shownPeriods,
  sortPeriods,
  toDate,
  toDay,
  type Week,
  weekOf,
} from './hours-rules';
import { type Saving, saveInClinic } from './clinic-saving';

const RECESS_NAME = 'Recesso';

export interface ClinicHoursView {
  /** Hoje, no fuso da clínica. */
  today: string;
  week: Week;
  /** As grades de quem tem agenda agora: encolher o horário as corta. */
  schedules: { professionalId: string; displayName: string; week: Week }[];
  /** De hoje até o fim do ano que vem. */
  nationalHolidays: {
    id: string;
    date: string;
    name: string;
    isClosed: boolean;
  }[];
  localHolidays: {
    id: string;
    date: string;
    name: string;
    scope: LocalHolidayScope;
  }[];
  /** Os que ainda não terminaram. */
  recesses: {
    id: string;
    startDate: string;
    endDate: string;
    name: string;
  }[];
}

/** Quando a clínica abre, e os dias em que ela fecha. */
@Injectable()
export class HoursService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async view(auth: AuthSession): Promise<ClinicHoursView> {
    const { id: clinicId, timezone } = activeMembership(auth).clinic;
    const today = localDate(new Date(), timezone);
    return runAsClinic(clinicId, async () => {
      const hours = await this.prisma.businessHours.findMany({
        where: { clinicId },
        orderBy: { opensAt: 'asc' },
      });
      const people = await this.prisma.professionalProfile.findMany({
        where: { clinicId, isActive: true },
        select: {
          ...{ id: true, displayName: true },
          schedules: {
            select: { weekday: true, opensAt: true, closesAt: true },
          },
        },
      });
      const holidays = await this.prisma.nationalHoliday.findMany({
        where: {
          date: {
            gte: toDate(today),
            lte: toDate(`${Number(today.slice(0, 4)) + 1}-12-31`),
          },
        },
        orderBy: { date: 'asc' },
      });
      const closures = await this.prisma.clinicClosure.findMany({
        where: { clinicId, endDate: { gte: toDate(today) } },
        orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }],
      });
      const open = new Set(
        closures
          .filter(({ isClosed }) => !isClosed)
          .map(({ nationalHolidayId }) => nationalHolidayId),
      );
      return {
        today,
        week: weekOf(hours),
        schedules: people
          .sort(byName(({ displayName }) => displayName))
          .map(({ id, displayName, schedules }) => ({
            ...{ professionalId: id, displayName, week: weekOf(schedules) },
          })),
        nationalHolidays: holidays.map(({ id, date, name }) => ({
          ...{ id, date: toDay(date), name, isClosed: !open.has(id) },
        })),
        localHolidays: closures.flatMap(({ id, startDate, name, scope }) =>
          scope ? [{ id, date: toDay(startDate), name, scope }] : [],
        ),
        recesses: closures
          .filter(({ kind }) => kind === 'RECESS')
          .map(({ id, startDate, endDate, name }) => ({
            ...{ id, startDate: toDay(startDate), endDate: toDay(endDate) },
            name,
          })),
      };
    });
  }

  async update(
    auth: AuthSession,
    body: UpdateClinicHoursDto,
    client: ClientInfo,
  ): Promise<ClinicHoursView> {
    await saveInClinic(this.prisma, auth, client, (saving) =>
      this.updateWithin(saving, body),
    );
    return this.view(auth);
  }

  /** Dentro de uma gravação que já começou. */
  async updateWithin(
    { tx, clinicId, auth, client }: Saving,
    body: UpdateClinicHoursDto,
  ): Promise<void> {
    const today = localDate(new Date(), activeMembership(auth).clinic.timezone);
    assertHours(body, today);
    const changes = {
      ...(await saveWeek(tx, clinicId, body)),
      ...(await saveDecisions(tx, clinicId, body, today)),
      ...(await removeClosures(tx, clinicId, body, today)),
      ...(await addClosures(tx, clinicId, body, today)),
    };
    if (Object.keys(changes).length === 0) return;
    await this.audit.record(
      tx,
      { clinicIds: [clinicId], platform: false },
      {
        ...{ action: 'clinic.hours_changed', actorId: auth.user.id },
        entity: { type: 'Clinic', id: clinicId },
        ...{ changes, client },
      },
    );
  }
}

type Tx = Prisma.TransactionClient;

async function saveWeek(
  tx: Tx,
  clinicId: string,
  { week = [] }: UpdateClinicHoursDto,
): Promise<Prisma.InputJsonObject> {
  if (week.length === 0) return {};
  const rows = await tx.businessHours.findMany({ where: { clinicId } });
  const changed: Record<string, Prisma.InputJsonObject> = {};
  for (const { weekday, periods } of week) {
    const from = shownPeriods(
      sortPeriods(rows.filter((row) => row.weekday === weekday)),
    );
    const next = sortPeriods(periods);
    const to = shownPeriods(next);
    if (from.join() === to.join()) continue;
    await tx.businessHours.deleteMany({ where: { clinicId, weekday } });
    if (next.length > 0) {
      await tx.businessHours.createMany({
        data: next.map((period) => ({ clinicId, weekday, ...period })),
      });
    }
    changed[weekday] = { from, to };
  }
  const days = Object.keys(changed);
  if (days.length === 0) return {};
  const schedules = await cutSchedules(tx, clinicId, days.map(Number));
  return { week: changed, ...(schedules.length > 0 && { schedules }) };
}

/** Só o feriado em que a clínica abre tem uma linha. */
async function saveDecisions(
  tx: Tx,
  clinicId: string,
  { nationalHolidays = [] }: UpdateClinicHoursDto,
  today: string,
): Promise<Prisma.InputJsonObject> {
  if (nationalHolidays.length === 0) return {};
  // Se um feriado vier duas vezes, vale o último.
  const wanted = new Map(
    nationalHolidays.map(({ id, isClosed }) => [id, isClosed]),
  );
  const ids = [...wanted.keys()];
  const holidays = await tx.nationalHoliday.findMany({
    where: { id: { in: ids } },
  });
  if (holidays.length < ids.length) {
    throw fieldError('nationalHolidays', 'Este feriado não está na lista.');
  }
  const open = await tx.clinicClosure.findMany({
    where: { clinicId, nationalHolidayId: { in: ids } },
  });
  const changed: Prisma.InputJsonObject[] = [];
  for (const { id, date, name } of holidays) {
    const wasClosed = !open.some((row) => row.nationalHolidayId === id);
    const isClosed = wanted.get(id) as boolean;
    if (isClosed === wasClosed) continue;
    if (toDay(date) < today) {
      throw fieldError(
        'nationalHolidays',
        'Este feriado já passou.',
        ErrorCode.PAST_DATE,
      );
    }
    if (isClosed) {
      await tx.clinicClosure.deleteMany({
        where: { clinicId, nationalHolidayId: id },
      });
    } else {
      await tx.clinicClosure.create({
        data: {
          ...{ clinicId, kind: 'NATIONAL_HOLIDAY', nationalHolidayId: id },
          ...{ name, startDate: date, endDate: date, isClosed },
        },
        select: { id: true },
      });
    }
    changed.push({
      ...{ date: toDay(date), name, from: wasClosed, to: isClosed },
    });
  }
  return changed.length > 0 ? { nationalHolidays: changed } : {};
}

type Closure = Pick<
  ClinicClosure,
  'kind' | 'scope' | 'name' | 'startDate' | 'endDate'
>;

const shownClosure = (row: Closure): Prisma.InputJsonObject => ({
  ...{ kind: row.kind, scope: row.scope, name: row.name },
  ...{ startDate: toDay(row.startDate), endDate: toDay(row.endDate) },
});

/**
 * O que já passou fica no banco, e o que outra aba já tirou é ignorado. O recesso
 * em andamento termina ontem: os dias em que a clínica fechou são história.
 */
async function removeClosures(
  tx: Tx,
  clinicId: string,
  { removeClosureIds = [] }: UpdateClinicHoursDto,
  today: string,
): Promise<Prisma.InputJsonObject> {
  if (removeClosureIds.length === 0) return {};
  const rows = await tx.clinicClosure.findMany({
    where: {
      ...{ clinicId, id: { in: removeClosureIds } },
      kind: { in: ['LOCAL_HOLIDAY', 'RECESS'] },
      endDate: { gte: toDate(today) },
    },
  });
  if (rows.length === 0) return {};
  const ongoing = rows.filter(({ startDate }) => toDay(startDate) < today);
  const removed = rows.filter((row) => !ongoing.includes(row));
  const endDate = toDate(dayBefore(today));
  if (ongoing.length > 0) {
    await tx.clinicClosure.updateMany({
      where: { clinicId, id: { in: ongoing.map(({ id }) => id) } },
      data: { endDate },
    });
  }
  if (removed.length > 0) {
    await tx.clinicClosure.deleteMany({
      where: { clinicId, id: { in: removed.map(({ id }) => id) } },
    });
  }
  return {
    ...(removed.length > 0 && { removed: removed.map(shownClosure) }),
    ...(ongoing.length > 0 && {
      ended: ongoing.map((row) => ({
        ...{ name: row.name, startDate: toDay(row.startDate) },
        endDate: { from: toDay(row.endDate), to: toDay(endDate) },
      })),
    }),
  };
}

const isSame = (a: Closure, b: Closure) =>
  a.kind === b.kind &&
  a.scope === b.scope &&
  a.name === b.name &&
  a.startDate.getTime() === b.startDate.getTime() &&
  a.endDate.getTime() === b.endDate.getTime();

/**
 * Dois recessos não se cruzam, e um dia só tem um feriado, contando os
 * nacionais. Um recesso pode passar por um feriado, como o do fim de ano.
 */
async function assertFree(
  tx: Tx,
  closure: Closure,
  others: Closure[],
): Promise<void> {
  const isTaken = others.some(
    ({ kind, startDate, endDate }) =>
      kind === closure.kind &&
      startDate <= closure.endDate &&
      endDate >= closure.startDate,
  );
  if (closure.kind === 'RECESS') {
    if (!isTaken) return;
    throw fieldError(
      'addRecesses',
      'Já há um recesso nesses dias.',
      ErrorCode.DATE_TAKEN,
    );
  }
  const national = await tx.nationalHoliday.findFirst({
    where: { date: closure.startDate },
    select: { id: true },
  });
  if (!isTaken && !national) return;
  throw fieldError(
    'addLocalHolidays',
    'Já há um feriado nesse dia.',
    ErrorCode.DATE_TAKEN,
  );
}

async function addClosures(
  tx: Tx,
  clinicId: string,
  { addLocalHolidays = [], addRecesses = [] }: UpdateClinicHoursDto,
  today: string,
): Promise<Prisma.InputJsonObject> {
  const wanted: Closure[] = [
    ...addLocalHolidays.map(({ date, name, scope }) => ({
      ...{ kind: 'LOCAL_HOLIDAY' as const, scope, name },
      ...{ startDate: toDate(date), endDate: toDate(date) },
    })),
    ...addRecesses.map(({ startDate, endDate, name }) => ({
      ...{ kind: 'RECESS' as const, scope: null, name: name || RECESS_NAME },
      ...{ startDate: toDate(startDate), endDate: toDate(endDate) },
    })),
  ];
  if (wanted.length === 0) return {};
  const current: Closure[] = await tx.clinicClosure.findMany({
    where: { clinicId, endDate: { gte: toDate(today) } },
  });
  const added: Closure[] = [];
  for (const closure of wanted) {
    const others = [...current, ...added];
    // O mesmo pedido mandado duas vezes não cria dois iguais.
    if (others.some((other) => isSame(other, closure))) continue;
    await assertFree(tx, closure, others);
    await tx.clinicClosure.create({
      data: { clinicId, ...closure },
      select: { id: true },
    });
    added.push(closure);
  }
  return added.length > 0 ? { added: added.map(shownClosure) } : {};
}
