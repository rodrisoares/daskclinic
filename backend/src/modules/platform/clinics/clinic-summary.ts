import type {
  BillingCycle,
  ClinicBlockKind,
  ClinicType,
  InviteStatus,
  Prisma,
} from '@prisma/client';
import { DEFAULT_TIME_ZONE, localDate } from '../../../common/utils/zoned-time';
import {
  graceEnd,
  type Situation,
  situationOf,
} from '../../subscription/situation';
import { monthlyCents, takesSeat } from '../../team/seats';

const DAY_MS = 24 * 60 * 60_000;
/** O teste que acaba logo pede um contato. */
const TRIAL_ALERT_DAYS = 3;

export interface HolderInviteView {
  id: string;
  name: string;
  email: string;
  status: 'PENDING' | 'EXPIRED' | 'DECLINED';
  sentAt: Date;
  expiresAt: Date;
  newInviteRequestedAt: Date | null;
  /** Com 0, já dá para reenviar. */
  resendInSeconds: number;
}

/** Uma clínica, como a lista e a página dela a mostram à plataforma. */
export interface ClinicSummary {
  id: string;
  name: string;
  /** Vazio no cadastro pelo site. */
  type: ClinicType | null;
  timezone: string;
  holder: { name: string; email: string } | null;
  /** Só enquanto ninguém é titular. */
  holderInvite: HolderInviteView | null;
  situation: Situation;
  cycle: BillingCycle;
  /** O atendente não vê valores. */
  monthlyCents: number | null;
  seats: number;
  usedSeats: number;
  createdAt: Date;
  createdByPlatform: boolean;
  lastActivityAt: Date | null;
  /** O último instante do teste, ou `null` antes de o convite ser aceito. */
  trialEndsAt: Date | null;
  graceEndsAt: Date | null;
  readOnlySince: Date | null;
  readOnlyBecause: 'TRIAL' | 'PAST_DUE' | null;
  blocked: {
    at: Date;
    kind: ClinicBlockKind;
    reason: string;
    byName: string;
  } | null;
  canceledAt: Date | null;
  purgeAt: Date | null;
}

const PERSON = { select: { name: true, email: true } } as const;

/** O que se lê de cada clínica. Nada de pacientes. */
export const CLINIC_SUMMARY = {
  include: {
    subscription: { include: { priceTable: true } },
    blockedBy: { select: { name: true } },
    members: {
      select: {
        role: true,
        alsoAttends: true,
        isHolder: true,
        isActive: true,
        lastAccessAt: true,
        user: PERSON,
      },
    },
    invites: {
      where: { OR: [{ status: 'PENDING' }, { becomesHolder: true }] },
    },
  },
} as const satisfies Prisma.ClinicDefaultArgs;

export type ClinicRow = Prisma.ClinicGetPayload<typeof CLINIC_SUMMARY>;
type Subscription = NonNullable<ClinicRow['subscription']>;
type Invite = ClinicRow['invites'][number];

const inviteStatus = (
  { status, expiresAt }: { status: InviteStatus; expiresAt: Date },
  now: Date,
): HolderInviteView['status'] => {
  if (status !== 'PENDING') return 'DECLINED';
  return expiresAt > now ? 'PENDING' : 'EXPIRED';
};

/** As vagas em uso, com as mesmas regras do `countUsedSeats()`. */
export function usedSeats(
  { members, invites }: Pick<ClinicRow, 'members' | 'invites'>,
  now: Date,
): number {
  return (
    members.filter((item) => item.isActive && takesSeat(item)).length +
    invites.filter((item) => isOpen(item, now) && takesSeat(item)).length
  );
}

export const isOpen = (
  { status, expiresAt }: Pick<Invite, 'status' | 'expiresAt'>,
  now: Date,
): boolean => status === 'PENDING' && expiresAt > now;

export function summarize(
  row: ClinicRow & { subscription: Subscription },
  {
    now,
    withValues,
    resendInSeconds,
  }: {
    now: Date;
    withValues: boolean;
    resendInSeconds: (email: string) => number;
  },
): ClinicSummary {
  const { subscription, members, invites, blockedAt, timezone } = row;
  const situation = situationOf(row, now);
  const holder = members.find((item) => item.isHolder)?.user ?? null;
  const invite = holder
    ? undefined
    : invites.find((item) => item.becomesHolder);
  const accesses = members.flatMap((item) => item.lastAccessAt ?? []);
  const { pastDueSince, trialEndsAt, cycle, seats, priceTable } = subscription;
  const isLocked = situation === 'READ_ONLY';
  // A tarefa agendada ainda não gravou: a trava começou logo depois do prazo.
  const end = pastDueSince ? graceEnd(pastDueSince, timezone) : trialEndsAt;
  const lockedAt = end && new Date(end.getTime() + 1);
  const isCanceled = situation === 'CANCELED';
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    timezone,
    holder: holder && { name: holder.name, email: holder.email },
    holderInvite: invite
      ? {
          id: invite.id,
          name: invite.name,
          email: invite.email,
          status: inviteStatus(invite, now),
          sentAt: invite.lastSentAt,
          expiresAt: invite.expiresAt,
          newInviteRequestedAt: invite.newInviteRequestedAt,
          resendInSeconds: resendInSeconds(invite.email),
        }
      : null,
    situation,
    cycle,
    monthlyCents: withValues ? monthlyCents(priceTable, cycle, seats) : null,
    seats,
    usedSeats: usedSeats(row, now),
    createdAt: row.createdAt,
    createdByPlatform: row.createdById !== null,
    lastActivityAt:
      accesses.length > 0
        ? new Date(Math.max(...accesses.map((date) => date.getTime())))
        : null,
    trialEndsAt,
    graceEndsAt: situation === 'PAST_DUE' ? end : null,
    readOnlySince: isLocked ? (subscription.readOnlySince ?? lockedAt) : null,
    readOnlyBecause: isLocked ? (pastDueSince ? 'PAST_DUE' : 'TRIAL') : null,
    blocked:
      blockedAt && row.blockedKind
        ? {
            at: blockedAt,
            kind: row.blockedKind,
            reason: row.blockedReason ?? '',
            byName: row.blockedBy?.name ?? '',
          }
        : null,
    canceledAt: isCanceled ? subscription.cancelEffectiveAt : null,
    purgeAt: isCanceled ? subscription.purgeAt : null,
  };
}

/** Quantos dias do calendário faltam. Hoje é 0. */
export const daysUntil = (end: Date, now: Date, timeZone: string): number =>
  Math.round(
    (Date.parse(localDate(end, timeZone)) -
      Date.parse(localDate(now, timeZone))) /
      DAY_MS,
  );

/** O teste que acaba em até 3 dias. */
const isTrialEnding = (item: ClinicSummary, now: Date) =>
  item.situation === 'TRIAL' &&
  item.trialEndsAt !== null &&
  daysUntil(item.trialEndsAt, now, item.timezone) <= TRIAL_ALERT_DAYS;
/** A tolerância que acaba hoje ou amanhã. */
const isGraceEnding = (item: ClinicSummary, now: Date) =>
  item.graceEndsAt !== null &&
  daysUntil(item.graceEndsAt, now, item.timezone) <= 1;
const isFresh = (item: ClinicSummary, now: Date) =>
  localDate(item.createdAt, DEFAULT_TIME_ZONE) ===
  localDate(now, DEFAULT_TIME_ZONE);

/** O que pede ação primeiro: o urgente, o aviso, a notícia e o resto. */
export function urgency(item: ClinicSummary, now: Date): number {
  const { situation, trialEndsAt, timezone, holderInvite } = item;
  const endsTomorrow =
    situation === 'TRIAL' &&
    trialEndsAt !== null &&
    daysUntil(trialEndsAt, now, timezone) <= 1;
  if (situation === 'BLOCKED' || isGraceEnding(item, now) || endsTomorrow) {
    return 0;
  }
  if (
    isTrialEnding(item, now) ||
    ['PAST_DUE', 'READ_ONLY', 'CANCELED'].includes(situation) ||
    (holderInvite && holderInvite.status !== 'PENDING')
  ) {
    return 1;
  }
  if (holderInvite) return 2;
  return isFresh(item, now) ? 3 : 4;
}

export const CLINIC_SORTS = [
  'action',
  'name',
  'situation',
  'cycle',
  'seats',
  'createdAt',
  'lastActivityAt',
] as const;
export type ClinicSort = (typeof CLINIC_SORTS)[number];

/** Na ordem dos nomes em português, que é o que a tela mostra. */
const SITUATION_ORDER: Record<Situation, number> = {
  ACTIVE: 0, // Ativa
  PAST_DUE: 1, // Atrasada
  BLOCKED: 2, // Bloqueada
  CANCELED: 3, // Cancelada
  TRIAL: 4, // Em teste
  READ_ONLY: 5, // Somente leitura
};
const CYCLE_ORDER: Record<BillingCycle, number> = {
  ANNUAL: 0,
  MONTHLY: 1,
  SEMIANNUAL: 2,
};

/** O prazo que está correndo. Quem não tem nenhum vai para o fim. */
const deadline = ({ situation, trialEndsAt, graceEndsAt }: ClinicSummary) =>
  (situation === 'TRIAL' ? trialEndsAt : graceEndsAt)?.getTime() ?? Infinity;

export function sortClinics(
  clinics: readonly ClinicSummary[],
  sort: ClinicSort,
  dir: 'asc' | 'desc',
  now: Date,
): ClinicSummary[] {
  const byName = (a: ClinicSummary, b: ClinicSummary) =>
    a.name.localeCompare(b.name, 'pt-BR', { numeric: true });
  if (sort === 'action') {
    return [...clinics].sort((a, b) => {
      const [x, y] = [deadline(a), deadline(b)];
      return (
        urgency(a, now) - urgency(b, now) ||
        (x === y ? 0 : x - y) ||
        byName(a, b)
      );
    });
  }
  const keys: Record<
    Exclude<ClinicSort, 'action' | 'name'>,
    (item: ClinicSummary) => number | null
  > = {
    situation: (item) => SITUATION_ORDER[item.situation],
    cycle: (item) => CYCLE_ORDER[item.cycle],
    seats: (item) => item.seats,
    createdAt: (item) => item.createdAt.getTime(),
    lastActivityAt: (item) => item.lastActivityAt?.getTime() ?? null,
  };
  const sign = dir === 'asc' ? 1 : -1;
  return [...clinics].sort((a, b) => {
    if (sort === 'name') return sign * byName(a, b);
    const [x, y] = [keys[sort](a), keys[sort](b)];
    // Sem valor, por último nas duas direções.
    if (x === null || y === null) {
      return Number(x === null) - Number(y === null) || byName(a, b);
    }
    return sign * (x - y) || byName(a, b);
  });
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Pelo nome da clínica e pelo nome ou e-mail de quem é (ou vai ser) titular. */
export function matchesSearch(item: ClinicSummary, search: string): boolean {
  const person = item.holder ?? item.holderInvite;
  return plain(
    `${item.name} ${person?.name ?? ''} ${person?.email ?? ''}`,
  ).includes(plain(search));
}

interface EndingView {
  id: string;
  name: string;
  /** O dia do prazo é o do relógio da clínica. */
  timezone: string;
  endsAt: Date;
}

export interface AttentionView {
  /** Testes que terminam em até 3 dias. */
  trials: EndingView[];
  /** Tolerâncias que terminam hoje ou amanhã. */
  graces: EndingView[];
  /** As clínicas de hoje. */
  fresh: {
    id: string;
    name: string;
    createdAt: Date;
    trialEndsAt: Date | null;
    createdByPlatform: boolean;
    timezone: string;
  }[];
}

/** Os cartões de "Para agir agora". */
export function attentionOf(
  clinics: readonly ClinicSummary[],
  now: Date,
): AttentionView {
  const ending = (end: (item: ClinicSummary) => Date | null) =>
    clinics
      .flatMap((item) => {
        const endsAt = end(item);
        return endsAt
          ? [{ id: item.id, name: item.name, timezone: item.timezone, endsAt }]
          : [];
      })
      .sort((a, b) => a.endsAt.getTime() - b.endsAt.getTime());
  return {
    trials: ending((item) =>
      isTrialEnding(item, now) ? item.trialEndsAt : null,
    ),
    graces: ending((item) =>
      isGraceEnding(item, now) ? item.graceEndsAt : null,
    ),
    fresh: clinics
      .filter((item) => isFresh(item, now))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((item) => ({
        id: item.id,
        name: item.name,
        timezone: item.timezone,
        createdAt: item.createdAt,
        trialEndsAt: item.trialEndsAt,
        createdByPlatform: item.createdByPlatform,
      })),
  };
}
