import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  currentRequestContext,
  runAsSystem,
  runAsUser,
} from '../../common/context/request-context';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { DEFAULT_TIME_ZONE, zonedToUtc } from '../../common/utils/zoned-time';
import { PrismaService } from '../../prisma/prisma.service';
import { rlsSettings } from '../../prisma/rls-client';
import { type AuthSession, hidesValues } from '../auth/auth-types';
import type {
  BellView,
  ChangeResult,
  NewNotification,
  NotificationPage,
  NotificationTab,
  NotificationView,
  UndoGroup,
} from './notification-types';
import type { ListNotificationsDto, UndoGroupDto } from './notifications.dto';

export const BELL_SIZE = 20;
export const PAGE_SIZE = 20;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
export const SNOOZE_MIN_MS = 5 * MINUTE_MS;
export const SNOOZE_MAX_MS = 90 * DAY_MS;

type Where = Prisma.NotificationWhereInput;

const VIEW = {
  id: true,
  category: true,
  title: true,
  body: true,
  link: true,
  screen: true,
  isFixed: true,
  readAt: true,
  snoozedUntil: true,
  createdAt: true,
} as const;

/** O sino em uso: o da clínica aberta ou o da plataforma. */
interface Scope {
  userId: string;
  clinicId: string | null;
  timeZone: string;
}

/**
 * Os avisos do sino. A plataforma lê a tabela de todos, então toda consulta diz
 * de quem é: o RLS sozinho não separa.
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Põe avisos no sino de uma pessoa. */
  async send(
    userId: string,
    notifications: readonly NewNotification[],
  ): Promise<void> {
    if (notifications.length === 0) return;
    await runAsUser(userId, () =>
      this.prisma.notification.createMany({
        data: notifications.map((item) => ({ ...item, userId })),
      }),
    );
  }

  /**
   * Põe avisos no sino de alguém dentro de uma transação já aberta: ou o que
   * aconteceu e o aviso ficam, ou nenhum. O resto dela segue como quem a abriu.
   */
  async sendWithin(
    tx: Prisma.TransactionClient,
    userId: string,
    notifications: readonly NewNotification[],
  ): Promise<void> {
    await enterUser(tx, userId);
    await tx.notification.createMany({
      data: notifications.map((item) => ({ ...item, userId })),
    });
    await enterUser(
      tx,
      rlsSettings(currentRequestContext() ?? { kind: 'request' }).userId,
    );
  }

  /** Põe um aviso no sino de cada super admin. */
  async sendToSuperAdmins(
    notification: Omit<NewNotification, 'clinicId'>,
  ): Promise<void> {
    const people = await runAsSystem(() =>
      this.prisma.user.findMany({
        where: { platformRole: 'SUPER_ADMIN', isActive: true },
        select: { id: true },
      }),
    );
    for (const { id } of people) {
      await this.send(id, [{ ...notification, clinicId: null }]);
    }
  }

  /** O sino. Sem clínica escolhida, só a contagem de cada uma. */
  async bell(auth: AuthSession): Promise<BellView> {
    const now = new Date();
    const userId = auth.user.id;
    const clinicIds = auth.memberships.map(({ clinic }) => clinic.id);
    const byClinic = await this.prisma.notification.groupBy({
      by: ['clinicId'],
      where: {
        userId,
        clinicId: { in: clinicIds },
        removedAt: null,
        readAt: null,
        ...awake(now),
      },
      _count: { _all: true },
    });
    const unreadByClinic: Record<string, number> = {};
    for (const { clinicId, _count } of byClinic) {
      if (clinicId) unreadByClinic[clinicId] = _count._all;
    }
    const scope = scopeOf(auth);
    if (!scope) {
      return { items: [], unread: 0, unreadByClinic, nextReturnAt: null };
    }
    const mine = inScope(scope);
    const [items, unread, next] = await Promise.all([
      this.prisma.notification.findMany({
        where: { ...mine, ...awake(now) },
        orderBy: [{ bellAt: 'desc' }, { id: 'desc' }],
        take: BELL_SIZE,
        select: VIEW,
      }),
      this.prisma.notification.count({
        where: { ...mine, readAt: null, ...awake(now) },
      }),
      this.prisma.notification.findFirst({
        where: { ...mine, snoozedUntil: { gt: now } },
        orderBy: { snoozedUntil: 'asc' },
        select: { snoozedUntil: true },
      }),
    ]);
    return {
      items: items.map((row) => view(row, now, auth)),
      unread,
      unreadByClinic,
      nextReturnAt: next?.snoozedUntil ?? null,
    };
  }

  async list(
    auth: AuthSession,
    filters: ListNotificationsDto,
  ): Promise<NotificationPage> {
    const scope = requireScope(auth);
    const now = new Date();
    const mine = inScope(scope);
    const base: Where = {
      AND: [mine, inTab(filters.tab, now), matching(filters, scope.timeZone)],
    };
    const count = (where: Where) =>
      this.prisma.notification.count({ where: { ...mine, ...where } });
    const [unread, read, snoozed, clearable, groups] = await Promise.all([
      count(inTab('unread', now)),
      count(inTab('read', now)),
      count(inTab('snoozed', now)),
      count({ ...inTab('read', now), isFixed: false }),
      this.prisma.notification.groupBy({
        by: ['category'],
        where: base,
        _count: { _all: true },
      }),
    ]);
    const categories = Object.fromEntries(
      groups.map(({ category, _count }) => [category, _count._all]),
    );
    const total = filters.category
      ? (categories[filters.category] ?? 0)
      : Object.values(categories).reduce((sum, n) => sum + n, 0);
    const page = Math.min(
      filters.page,
      Math.max(1, Math.ceil(total / PAGE_SIZE)),
    );
    const rows = await this.prisma.notification.findMany({
      where: filters.category
        ? { AND: [base, { category: filters.category }] }
        : base,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: VIEW,
    });
    return {
      items: rows.map((row) => view(row, now, auth)),
      page,
      pageSize: PAGE_SIZE,
      total,
      tabs: { all: unread + read, unread, read, snoozed },
      categories,
      clearable,
    };
  }

  /** Marca como lido ou não lido. Um adiado não muda: ele volta não lido. */
  setRead(
    auth: AuthSession,
    ids: string[],
    isRead: boolean,
  ): Promise<ChangeResult> {
    const now = new Date();
    const where = inTab(isRead ? 'unread' : 'read', now);
    return this.change(auth, { id: { in: ids }, ...where }, 'all', (tx, rows) =>
      markRead(tx, rows, isRead, now),
    );
  }

  readAll(auth: AuthSession): Promise<ChangeResult> {
    const now = new Date();
    return this.change(auth, inTab('unread', now), 'all', (tx, rows) =>
      markRead(tx, rows, true, now),
    );
  }

  async snooze(
    auth: AuthSession,
    ids: string[],
    localUntil: string,
  ): Promise<ChangeResult> {
    const until = snoozeTime(localUntil, requireScope(auth).timeZone);
    return this.change(auth, { id: { in: ids } }, 'not-fixed', (tx, rows) =>
      update(tx, rows, { snoozedUntil: until, readAt: null }),
    );
  }

  /** Volta agora, como não lido, para o topo do sino. */
  cancelSnooze(auth: AuthSession, ids: string[]): Promise<ChangeResult> {
    const now = new Date();
    return this.change(
      auth,
      { id: { in: ids }, ...inTab('snoozed', now) },
      'not-fixed',
      (tx, rows) => update(tx, rows, { snoozedUntil: now, readAt: null }),
    );
  }

  remove(auth: AuthSession, ids: string[]): Promise<ChangeResult> {
    return this.change(auth, { id: { in: ids } }, 'not-fixed', (tx, rows) =>
      update(tx, rows, { removedAt: new Date() }),
    );
  }

  clearRead(auth: AuthSession): Promise<ChangeResult> {
    const now = new Date();
    return this.change(auth, inTab('read', now), 'not-fixed', (tx, rows) =>
      update(tx, rows, { removedAt: now }),
    );
  }

  /** O "Desfazer": cada aviso volta a como estava. */
  async undo(auth: AuthSession, groups: UndoGroupDto[]): Promise<void> {
    const { userId, clinicId } = requireScope(auth);
    const now = new Date();
    const limit = now.getTime() + SNOOZE_MAX_MS;
    await this.prisma.$transaction(async (tx) => {
      for (const { ids, isRead, snoozedUntil } of groups) {
        const until = snoozedUntil ? new Date(snoozedUntil) : null;
        if (until && until.getTime() > limit) throw snoozeOutOfRange();
        const rows = await tx.notification.findMany({
          // Sem o filtro dos removidos: é daqui que eles voltam.
          where: { id: { in: ids }, userId, clinicId },
          select: STATE,
        });
        const loose = rows.filter((row) => !row.isFixed);
        await update(tx, loose, { removedAt: null, snoozedUntil: until });
        await markRead(tx, rows, isRead, now);
      }
    });
  }

  /**
   * Muda os avisos do sino em uso que passam no filtro, e devolve como eles
   * estavam. Adiar e remover deixam os fixos de fora.
   */
  private change(
    auth: AuthSession,
    where: Where,
    which: 'all' | 'not-fixed',
    apply: (tx: Prisma.TransactionClient, rows: StateRow[]) => Promise<void>,
  ): Promise<ChangeResult> {
    const mine = inScope(requireScope(auth));
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.notification.findMany({
        where: { ...mine, ...where },
        select: STATE,
      });
      const rows =
        which === 'all' ? found : found.filter((row) => !row.isFixed);
      await apply(tx, rows);
      return {
        changed: rows.length,
        fixed: found.length - rows.length,
        undo: undoOf(rows),
      };
    });
  }
}

const enterUser = (tx: Prisma.TransactionClient, userId: string) =>
  tx.$queryRaw`SELECT set_config('app.user_id', ${userId}, true) AS user_id`;

const STATE = {
  id: true,
  isFixed: true,
  groupKey: true,
  readAt: true,
  snoozedUntil: true,
} as const;
type StateRow = Prisma.NotificationGetPayload<{ select: typeof STATE }>;
type ViewRow = Prisma.NotificationGetPayload<{ select: typeof VIEW }>;

function scopeOf({ user, active }: AuthSession): Scope | null {
  if (active) {
    const { id, timezone } = active.clinic;
    return { userId: user.id, clinicId: id, timeZone: timezone };
  }
  if (!user.platformRole) return null;
  return { userId: user.id, clinicId: null, timeZone: DEFAULT_TIME_ZONE };
}

function requireScope(auth: AuthSession): Scope {
  const scope = scopeOf(auth);
  if (scope) return scope;
  throw new DomainException({
    code: ErrorCode.CLINIC_REQUIRED,
    message: 'Escolha a clínica antes de continuar.',
  });
}

const inScope = ({ userId, clinicId }: Scope) => ({
  userId,
  clinicId,
  removedAt: null,
});

/** Fora do adiamento: nunca foi adiado, ou a hora já chegou. */
const awake = (now: Date) => ({
  OR: [{ snoozedUntil: null }, { snoozedUntil: { lte: now } }],
});

function inTab(tab: NotificationTab, now: Date): Where {
  if (tab === 'snoozed') return { snoozedUntil: { gt: now } };
  if (tab === 'all') return awake(now);
  return { ...awake(now), readAt: tab === 'read' ? { not: null } : null };
}

/** A busca e o período. */
function matching(
  { search, from, to }: ListNotificationsDto,
  timeZone: string,
): Where {
  const words = search && normalizeSearch(search);
  return {
    ...(words && { searchText: { contains: words } }),
    createdAt: {
      ...(from && { gte: dayStart(inRange(from), timeZone) }),
      ...(to && { lt: dayStart(nextDay(inRange(to)), timeZone) }),
    },
  };
}

/** Como o `normalize_for_search()` do banco. O `%` e o `_` não são curingas. */
const normalizeSearch = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[\\%_]/g, String.raw`\$&`);

/**
 * O campo de data manda o ano pela metade enquanto a pessoa digita (`0002`), e
 * o banco recusa os extremos. Nenhum aviso é de fora destes anos.
 */
function inRange(day: string): string {
  if (day < '1900') return '1900-01-01';
  return day > '9000' ? '9000-01-01' : day;
}

function dayStart(day: string, timeZone: string): Date {
  const start = zonedToUtc(`${day}T00:00`, timeZone);
  if (start) return start;
  throw new DomainException({
    code: ErrorCode.VALIDATION_ERROR,
    message: 'Esta data não existe.',
  });
}

function nextDay(day: string): string {
  const next = new Date(Date.parse(day) + DAY_MS);
  return Number.isNaN(next.getTime()) ? day : next.toISOString().slice(0, 10);
}

/** De 5 minutos a 90 dias. O formulário só tem minutos: os segundos não contam. */
function snoozeTime(local: string, timeZone: string): Date {
  const until = zonedToUtc(local, timeZone);
  const now = Date.now();
  if (
    !until ||
    until.getTime() < Math.floor(now / MINUTE_MS) * MINUTE_MS + SNOOZE_MIN_MS ||
    until.getTime() > now + SNOOZE_MAX_MS
  ) {
    throw snoozeOutOfRange();
  }
  return until;
}

const snoozeOutOfRange = () =>
  new DomainException({
    code: ErrorCode.VALIDATION_ERROR,
    message: 'O adiamento vai de 5 minutos a 90 dias.',
  });

async function update(
  tx: Prisma.TransactionClient,
  rows: StateRow[],
  data: Prisma.NotificationUpdateManyMutationInput,
): Promise<void> {
  if (rows.length === 0) return;
  await tx.notification.updateMany({
    where: { id: { in: rows.map((row) => row.id) } },
    data,
  });
}

/** Lê ou deixa de ler, junto com o mesmo aviso nas outras clínicas. */
async function markRead(
  tx: Prisma.TransactionClient,
  rows: StateRow[],
  isRead: boolean,
  now: Date,
): Promise<void> {
  const data = { readAt: isRead ? now : null };
  await update(tx, rows, data);
  const groups = rows.flatMap(({ groupKey }) => groupKey ?? []);
  if (groups.length === 0) return;
  await tx.notification.updateMany({
    where: { groupKey: { in: groups } },
    data,
  });
}

function undoOf(rows: StateRow[]): UndoGroup[] {
  const groups = new Map<string, UndoGroup>();
  for (const { id, readAt, snoozedUntil } of rows) {
    const isRead = readAt !== null;
    const key = `${isRead} ${snoozedUntil?.toISOString()}`;
    const group = groups.get(key);
    if (group) group.ids.push(id);
    else groups.set(key, { ids: [id], isRead, snoozedUntil });
  }
  return [...groups.values()];
}

/** Um valor em reais, como os avisos o escrevem. */
const MONEY = /R\$\s?\d[\d.]*(,\d{2})?/g;

const view = (
  { readAt, snoozedUntil, ...row }: ViewRow,
  now: Date,
  auth: AuthSession,
): NotificationView => ({
  ...row,
  body: hidesValues(auth) ? row.body.replace(MONEY, 'R$ •••') : row.body,
  isRead: readAt !== null,
  snoozedUntil: snoozedUntil && snoozedUntil > now ? snoozedUntil : null,
});
