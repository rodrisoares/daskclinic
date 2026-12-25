import { Injectable } from '@nestjs/common';
import type { ClinicRole } from '@prisma/client';
import { runAsSystem } from '../../common/context/request-context';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { PrismaService } from '../../prisma/prisma.service';
import { assertNotReadOnly } from '../auth/access.guard';
import { type PersonPhoto, personPhoto } from '../auth/account/person-photo';
import {
  accountPerson,
  type AuthSession,
  type ClientInfo,
  loggedIn,
} from '../auth/auth-types';
import { ConfirmationService } from '../auth/confirmation.service';
import {
  codeInvalid,
  TwoFactorService,
} from '../auth/two-factor/two-factor.service';
import {
  endOf,
  minutesBetween,
  renewUntil,
  SUPPORT_ACCESS_MS,
  SUPPORT_UNLOCK_MS,
} from './support-access-rules';
import {
  ACCESS,
  type AccessRow,
  lastView,
  SupportAccessStore,
} from './support-access.store';
import type { StartSupportAccessDto } from './support-access.dto';

export interface SupportPersonView {
  /** O vínculo com a clínica. */
  id: string;
  name: string;
  photo: PersonPhoto | null;
  role: ClinicRole;
  isHolder: boolean;
  lastAccessAt: Date | null;
  isViewed: boolean;
}

interface ViewedView {
  name: string;
  role: ClinicRole;
  isHolder: boolean;
}

export interface OngoingAccessView {
  id: string;
  staffName: string;
  isMine: boolean;
  clinicId: string;
  clinicName: string;
  viewed: ViewedView;
  startedAt: Date;
  secondsLeft: number;
  /** Com as alterações liberadas agora. */
  isUnlocked: boolean;
  reason: string;
}

export interface PastAccessView {
  id: string;
  staffName: string;
  startedAt: Date;
  /** `null`: ainda em andamento. */
  minutes: number | null;
  /** Na ordem em que foram vistas. */
  viewed: ViewedView[];
  wasUnlocked: boolean;
  reason: string;
}

export interface AccessHistoryView {
  items: PastAccessView[];
  total: number;
}

const viewedOf = ({
  user,
  role,
  isHolder,
}: AccessRow['views'][number]): ViewedView => ({
  ...{ name: user.name, role, isHolder },
});

/** O "ver como": entrar, liberar as alterações, trocar, renovar e encerrar. */
@Injectable()
export class SupportAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: SupportAccessStore,
    private readonly confirmation: ConfirmationService,
    private readonly twoFactor: TwoFactorService,
  ) {}

  async start(
    auth: AuthSession,
    clinicId: string,
    { memberId, reason, password, code, endOther }: StartSupportAccessDto,
    client: ClientInfo,
  ): Promise<void> {
    const member = await this.memberOf(clinicId, memberId);
    const open = await this.store.findOpen(auth.user.id);
    // Quem já passou do prazo de renovar não segura ninguém.
    const isOver = open && renewUntil(open.expiresAt) <= new Date();
    if (open && !isOver && !endOther) {
      throw new DomainException({
        code: ErrorCode.SUPPORT_ALREADY_OPEN,
        message: 'Você já tem um acesso de suporte aberto em outro aparelho.',
        details: {
          clinicName: open.clinic.name,
          viewedAsName: lastView(open).user.name,
        },
      });
    }
    if (code) {
      await this.confirmation.confirm(
        auth,
        client,
        () => this.twoFactor.consumeCode(accountPerson(auth), code, client),
        codeInvalid,
      );
    } else {
      await this.confirmation.confirmPassword(auth, password ?? '', client);
    }
    if (open) {
      await this.store.finish(
        open,
        isOver ? 'EXPIRED' : 'REPLACED',
        isOver ? undefined : client,
      );
    }
    const { id, name } = auth.user;
    await this.store.start(
      { id, name, sessionId: auth.sessionId },
      member,
      { clinicId, reason },
      client,
    );
  }

  /** Quem pode ser visto na clínica do acesso em andamento. */
  async people(auth: AuthSession): Promise<SupportPersonView[]> {
    const { clinicId } = await this.current(auth);
    const members = await runAsSystem(() =>
      this.prisma.clinicMember.findMany({
        where: {
          ...{ clinicId, isActive: true },
          user: { isActive: true, platformRole: null },
        },
        orderBy: { joinedAt: 'asc' },
        include: {
          user: { select: { id: true, name: true, photoVersion: true } },
        },
      }),
    );
    return members.map(({ id, role, isHolder, lastAccessAt, user }) => ({
      ...{ id, role, isHolder, lastAccessAt, name: user.name },
      photo: personPhoto(user),
      isViewed: user.id === auth.user.id,
    }));
  }

  /** Vale 5 minutos, sem passar do fim do acesso. */
  async unlock(
    auth: AuthSession,
    password: string,
    client: ClientInfo,
  ): Promise<void> {
    const access = await this.current(auth);
    assertNotReadOnly(auth);
    await this.confirmation.confirmPassword(auth, password, client);
    const now = new Date();
    const until = Math.min(
      now.getTime() + SUPPORT_UNLOCK_MS,
      access.expiresAt.getTime(),
    );
    const done = await this.store.update(
      access,
      { expiresAt: { gt: now } },
      { writeUnlockedUntil: new Date(until) },
      'support.unlocked',
      client,
    );
    if (!done) throw supportChanged();
  }

  /** De volta ao só leitura. Repetir não muda nada. */
  async lock(auth: AuthSession, client: ClientInfo): Promise<void> {
    await this.store.update(
      await this.current(auth),
      { writeUnlockedUntil: { not: null } },
      { writeUnlockedUntil: null },
      'support.locked',
      client,
    );
  }

  async switchTo(
    auth: AuthSession,
    memberId: string,
    client: ClientInfo,
  ): Promise<void> {
    const access = await this.current(auth);
    const member = await this.memberOf(access.clinicId, memberId);
    if (member.userId === auth.user.id) return;
    if (!(await this.store.switchTo(access, member, client))) {
      throw supportChanged();
    }
  }

  /**
   * Mais 15 minutos, de novo só para leitura. Só depois que o tempo acaba; antes
   * disso, outra aba já renovou.
   */
  async renew(auth: AuthSession, client: ClientInfo): Promise<void> {
    const access = await this.current(auth);
    const now = new Date();
    if (access.expiresAt > now) return;
    await this.store.update(
      access,
      { expiresAt: access.expiresAt },
      {
        expiresAt: new Date(now.getTime() + SUPPORT_ACCESS_MS),
        writeUnlockedUntil: null,
      },
      'support.renewed',
      client,
    );
  }

  /** Encerra, ou só confirma que a tela já sabe do fim. */
  async end(auth: AuthSession, client: ClientInfo): Promise<void> {
    if (auth.support) {
      const access = await this.current(auth);
      await this.store.finish(access, 'MANUAL', client);
    }
    await this.store.leave(loggedIn(auth).id, auth.sessionId);
  }

  /** Os acessos em andamento em toda a plataforma. */
  async ongoing(auth: AuthSession): Promise<OngoingAccessView[]> {
    const now = Date.now();
    const rows = await this.prisma.supportAccess.findMany({
      where: { endedAt: null },
      orderBy: { startedAt: 'asc' },
      ...ACCESS,
    });
    return rows
      .filter(({ expiresAt }) => renewUntil(expiresAt).getTime() > now)
      .map((row) => ({
        ...{ id: row.id, reason: row.reason, startedAt: row.startedAt },
        staffName: row.platformUser.name,
        isMine: row.platformUserId === auth.user.id,
        clinicId: row.clinic.id,
        clinicName: row.clinic.name,
        viewed: viewedOf(lastView(row)),
        secondsLeft: Math.max(
          0,
          Math.ceil((row.expiresAt.getTime() - now) / 1000),
        ),
        isUnlocked: (row.writeUnlockedUntil?.getTime() ?? 0) > now,
      }));
  }

  /** Os acessos de uma clínica, do mais novo para o mais antigo. */
  async history(clinicId: string, limit: number): Promise<AccessHistoryView> {
    const [rows, total] = await Promise.all([
      this.prisma.supportAccess.findMany({
        where: { clinicId },
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        take: limit,
        ...ACCESS,
      }),
      this.prisma.supportAccess.count({ where: { clinicId } }),
    ]);
    const now = new Date();
    return {
      total,
      items: rows.map((row) => {
        // A varredura passa a cada minuto: o prazo já vencido vale na hora.
        const end =
          row.endedAt ??
          (renewUntil(row.expiresAt) <= now ? endOf(row.expiresAt, now) : null);
        return {
          ...{ id: row.id, reason: row.reason, startedAt: row.startedAt },
          staffName: row.platformUser.name,
          minutes: end && minutesBetween(row.startedAt, end),
          viewed: row.views.map(viewedOf),
          wasUnlocked: row.views.some(({ wasUnlocked }) => wasUnlocked),
        };
      }),
    };
  }

  private async memberOf(clinicId: string, memberId: string) {
    const member = await this.store.member(clinicId, { id: memberId });
    if (member) return member;
    throw new DomainException({
      code: ErrorCode.CONFLICT,
      message:
        'Esta pessoa não pode mais ser escolhida. Confira a lista e tente de novo.',
    });
  }

  private async current({ support }: AuthSession): Promise<AccessRow> {
    const access = support && (await this.store.find(support.accessId));
    if (access && !access.endedAt) return access;
    throw supportChanged();
  }
}

/** Mudou em outra aba, ou terminou no mesmo instante. */
const supportChanged = () =>
  new DomainException({
    code: ErrorCode.CONFLICT,
    message: 'O acesso de suporte mudou em outra aba. Confira e tente de novo.',
  });
