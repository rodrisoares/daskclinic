import { Injectable } from '@nestjs/common';
import type { ClinicRole, LegalDocumentKind, Prisma } from '@prisma/client';
import { DomainException } from '../../../common/errors/domain.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import { PrismaService } from '../../../prisma/prisma.service';
import { type PersonPhoto, personPhoto } from '../../auth/account/person-photo';
import type { AuthSession } from '../../auth/auth-types';
import { ACCEPTED_KINDS } from '../../legal/legal-documents';
import type { Situation } from '../../subscription/situation';
import { monthlyCents, takesSeat } from '../../team/seats';
import {
  acceptedAt,
  mustAccept,
  VERSION_ACCEPTANCES,
  versionsInForce,
} from '../documents/acceptances';
import { ClinicHistory, type HistoryItem } from './clinic-history';
import {
  type AttentionView,
  attentionOf,
  CLINIC_SUMMARY,
  type ClinicRow,
  type ClinicSummary,
  isOpen,
  matchesSearch,
  sortClinics,
  summarize,
} from './clinic-summary';
import type { ListClinicsDto } from './clinics.dto';
import { HolderInviteLimiter } from './holder-invite-limiter';

export interface ClinicListView {
  items: ClinicSummary[];
  /** Com os filtros. */
  total: number;
  /** Sem os filtros. */
  counts: Record<Situation | 'ALL', number>;
  attention: AttentionView;
}

export interface ClinicMemberView {
  id: string;
  name: string;
  email: string;
  photo: PersonPhoto | null;
  role: ClinicRole;
  isHolder: boolean;
  alsoAttends: boolean;
  takesSeat: boolean;
  isActive: boolean;
  /** O acesso de suporte só vê como alguém ativo e de fora da plataforma. */
  canBeViewed: boolean;
  twoFactorEnabled: boolean;
  lastAccessAt: Date | null;
  deactivatedAt: Date | null;
  /** O e-mail novo pedido pelo suporte, à espera da confirmação. */
  pendingEmail: string | null;
}

export interface ClinicInviteView {
  id: string;
  name: string;
  email: string;
  role: ClinicRole;
  alsoAttends: boolean;
  takesSeat: boolean;
  sentAt: Date;
  expiresAt: Date;
  isExpired: boolean;
}

export interface ClinicLegalView {
  kind: LegalDocumentKind;
  version: number;
  effectiveAt: Date;
  people: {
    memberId: string;
    name: string;
    role: ClinicRole;
    isHolder: boolean;
    acceptedAt: Date | null;
  }[];
}

export interface ClinicDetail extends ClinicSummary {
  createdByName: string | null;
  /** Os valores: `null` para o atendente. */
  baseCents: number | null;
  seatCents: number | null;
  priceTableNumber: number | null;
  trialStartedAt: Date | null;
  seatHolders: { name: string; kind: 'member' | 'invite' }[];
  lastSeatChange: {
    at: Date;
    from: number;
    to: number;
    byName: string;
    byPlatform: boolean;
  } | null;
  /** Outra tabela de preços marcada para esta clínica. */
  priceChange: {
    tableNumber: number;
    appliesAt: Date;
    monthlyCents: number;
    baseCents: number;
    seatCents: number;
  } | null;
  members: ClinicMemberView[];
  invites: ClinicInviteView[];
  legal: ClinicLegalView[];
  history: HistoryItem[];
  can: Record<'block' | 'unblock' | 'extendTrial' | 'changeSeats', boolean>;
}

const DETAIL = {
  include: {
    ...CLINIC_SUMMARY.include,
    createdBy: { select: { name: true } },
    members: {
      orderBy: { joinedAt: 'asc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            photoVersion: true,
            isActive: true,
            platformRole: true,
            twoFactor: { select: { enabledAt: true } },
            emailChanges: {
              where: {
                confirmedAt: null,
                canceledAt: null,
                confirmTokenHash: { not: null },
              },
              select: { newEmail: true, expiresAt: true },
            },
          },
        },
      },
    },
    seatChanges: {
      orderBy: { createdAt: 'desc' },
      take: 1,
      include: { changedBy: { select: { name: true } } },
    },
    priceChanges: {
      where: { appliedAt: null, canceledAt: null },
      orderBy: { appliesAt: 'asc' },
      take: 1,
      include: { priceTable: true },
    },
  },
} as const satisfies Prisma.ClinicDefaultArgs;

/** Só o super admin vê valores. */
const seesValues = ({ user }: AuthSession) =>
  user.platformRole === 'SUPER_ADMIN';

/** As clínicas, como a equipe da plataforma as vê. Nada de pacientes. */
@Injectable()
export class ClinicsViewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly history: ClinicHistory,
    private readonly inviteLimiter: HolderInviteLimiter,
  ) {}

  async list(
    auth: AuthSession,
    query: ListClinicsDto,
  ): Promise<ClinicListView> {
    const now = new Date();
    // A clínica de demonstração não tem assinatura e fica fora.
    const rows = await this.prisma.clinic.findMany({
      where: { subscription: { isNot: null } },
      ...CLINIC_SUMMARY,
    });
    const all = rows.flatMap((row) => this.summary(row, auth, now) ?? []);
    const counts: ClinicListView['counts'] = {
      ...{ ALL: all.length, TRIAL: 0, ACTIVE: 0, PAST_DUE: 0 },
      ...{ READ_ONLY: 0, CANCELED: 0, BLOCKED: 0 },
    };
    for (const { situation } of all) counts[situation] += 1;
    const { situation, cycle, search, sort, dir, limit } = query;
    const found = all.filter(
      (item) =>
        (!situation || item.situation === situation) &&
        (!cycle || item.cycle === cycle) &&
        (!search || matchesSearch(item, search)),
    );
    return {
      items: sortClinics(found, sort, dir, now).slice(0, limit),
      total: found.length,
      counts,
      attention: attentionOf(all, now),
    };
  }

  async detail(auth: AuthSession, clinicId: string): Promise<ClinicDetail> {
    const now = new Date();
    const row = await this.prisma.clinic.findUnique({
      where: { id: clinicId },
      ...DETAIL,
    });
    const summary = row && this.summary(row, auth, now);
    if (!row?.subscription || !summary) throw clinicNotFound();
    const withValues = seesValues(auth);
    const { subscription, members, invites } = row;
    const { priceTable, cycle, seats, status } = subscription;
    const base = monthlyCents(priceTable, cycle, 1);
    const open = invites.filter(
      (item) => item.status === 'PENDING' && !item.becomesHolder,
    );
    const [seatChange] = row.seatChanges;
    const [next] = row.priceChanges;
    return {
      ...summary,
      createdByName: row.createdBy?.name ?? null,
      baseCents: withValues ? base : null,
      seatCents: withValues ? priceTable.seatMonthlyCents : null,
      priceTableNumber: withValues ? priceTable.number : null,
      trialStartedAt: subscription.trialStartedAt,
      seatHolders: [
        ...members
          .filter((item) => item.isActive && takesSeat(item))
          .map(({ user }) => ({ name: user.name, kind: 'member' as const })),
        ...invites
          .filter((item) => isOpen(item, now) && takesSeat(item))
          .map(({ name }) => ({ name, kind: 'invite' as const })),
      ],
      lastSeatChange: seatChange
        ? {
            at: seatChange.createdAt,
            from: seatChange.fromSeats,
            to: seatChange.toSeats,
            byName: seatChange.changedBy.name,
            byPlatform: seatChange.source === 'PLATFORM',
          }
        : null,
      priceChange:
        next && withValues
          ? {
              tableNumber: next.priceTable.number,
              appliesAt: next.appliesAt,
              monthlyCents: monthlyCents(next.priceTable, cycle, seats),
              baseCents: monthlyCents(next.priceTable, cycle, 1),
              seatCents: next.priceTable.seatMonthlyCents,
            }
          : null,
      members: members.map(({ user, ...item }) => ({
        ...{ id: item.id, name: user.name, email: user.email },
        photo: personPhoto(user),
        role: item.role,
        isHolder: item.isHolder,
        alsoAttends: item.alsoAttends,
        takesSeat: item.isActive && takesSeat(item),
        isActive: item.isActive,
        canBeViewed: item.isActive && user.isActive && !user.platformRole,
        twoFactorEnabled: Boolean(user.twoFactor?.enabledAt),
        lastAccessAt: item.lastAccessAt,
        deactivatedAt: item.deactivatedAt,
        pendingEmail:
          user.emailChanges.find(({ expiresAt }) => expiresAt > now)
            ?.newEmail ?? null,
      })),
      invites: open.map((item) => ({
        ...{ id: item.id, name: item.name, email: item.email },
        role: item.role,
        alsoAttends: item.alsoAttends,
        takesSeat: isOpen(item, now) && takesSeat(item),
        sentAt: item.lastSentAt,
        expiresAt: item.expiresAt,
        isExpired: !isOpen(item, now),
      })),
      legal: await this.legal(
        clinicId,
        members.filter(({ isActive }) => isActive),
        now,
      ),
      history: await this.history.of(row, withValues),
      can: {
        block: summary.situation !== 'BLOCKED',
        unblock: summary.situation === 'BLOCKED',
        extendTrial: canExtendTrial(summary),
        changeSeats: status !== 'CANCELED',
      },
    };
  }

  private async legal(
    clinicId: string,
    members: {
      id: string;
      role: ClinicRole;
      isHolder: boolean;
      user: { id: string; name: string };
    }[],
    now: Date,
  ): Promise<ClinicLegalView[]> {
    const versions = versionsInForce(
      await this.prisma.legalDocumentVersion.findMany({
        select: {
          ...VERSION_ACCEPTANCES.select,
          acceptances: {
            ...VERSION_ACCEPTANCES.select.acceptances,
            where: {
              OR: [
                { clinicId },
                { userId: { in: members.map(({ user }) => user.id) } },
              ],
            },
          },
        },
      }),
      now,
    );
    return ACCEPTED_KINDS.flatMap((kind) => {
      const current = versions.get(kind);
      if (!current) return [];
      return [
        {
          kind,
          version: current.version,
          effectiveAt: current.effectiveAt,
          people: members
            .filter((item) => mustAccept(kind, item))
            .map(({ id, role, isHolder, user }) => ({
              ...{ memberId: id, name: user.name, role, isHolder },
              acceptedAt: acceptedAt(current, { userId: user.id, clinicId }),
            })),
        },
      ];
    });
  }

  private summary(
    row: ClinicRow,
    auth: AuthSession,
    now: Date,
  ): ClinicSummary | null {
    const { subscription } = row;
    if (!subscription) return null;
    return summarize(
      { ...row, subscription },
      {
        now,
        withValues: seesValues(auth),
        resendInSeconds: (email) => this.inviteLimiter.waitFor(email),
      },
    );
  }
}

/** Em teste, com ele já começado, ou travada porque o teste acabou. */
export const canExtendTrial = ({
  situation,
  trialEndsAt,
  readOnlyBecause,
}: Pick<
  ClinicSummary,
  'situation' | 'trialEndsAt' | 'readOnlyBecause'
>): boolean =>
  trialEndsAt !== null &&
  (situation === 'TRIAL' ||
    (situation === 'READ_ONLY' && readOnlyBecause === 'TRIAL'));

export const clinicNotFound = () =>
  new DomainException({
    code: ErrorCode.NOT_FOUND,
    message: 'Esta clínica não foi encontrada.',
  });
