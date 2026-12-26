import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import type { PendingStep } from '../../common/access/access.decorators';
import {
  runAsClinic,
  runAsSystem,
  runAsUser,
} from '../../common/context/request-context';
import { sha256 } from '../../common/crypto/sha256';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { parseUserAgent } from '../../common/utils/user-agent';
import { PrismaService } from '../../prisma/prisma.service';
import { type AuditedPerson, AuditService } from '../audit/audit.service';
import type { AuditAction } from '../audit/audit-actions';
import { LegalService } from '../legal/legal.service';
import { permissionsOf } from '../permissions/permissions';
import { SITUATION_SELECT, situationOf } from '../subscription/situation';
import { endOfAccess } from '../support-access/support-access-rules';
import {
  lastView,
  SupportAccessStore,
} from '../support-access/support-access.store';
import type { SessionTokens } from './auth-cookies';
import { sessionEnded } from './auth-messages';
import {
  type AuthSession,
  type ClientInfo,
  loggedIn,
  type SignIn,
  type SupportEnded,
  type SupportSession,
  twoFactorRequiredSince,
} from './auth-types';
import {
  ACCESS_TTL_SECONDS,
  type TokenClaims,
  TokenService,
} from './token.service';

/** "Manter conectado": 7 dias, contados do último uso. */
export const PERSISTENT_TTL_SECONDS = 7 * 24 * 60 * 60;
/** Sem "manter conectado": 12 horas sem uso. */
export const IDLE_TTL_SECONDS = 12 * 60 * 60;
/**
 * Duas abas podem renovar juntas: por este tempo, o token anterior é tratado
 * como corrida entre elas. Depois, é um token copiado.
 */
export const ROTATION_GRACE_MS = 30_000;
/** O último uso é gravado no máximo uma vez por minuto. */
const ACTIVITY_EVERY_MS = 60_000;

/** O link "não fui eu" do e-mail de aparelho novo. */
export const NOT_ME_TTL_MS = 24 * 60 * 60_000;

/** O que a sessão lê da pessoa, com as clínicas dela. */
const PERSON_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  platformRole: true,
  theme: true,
  sidebarCollapsed: true,
  teamView: true,
  clinicsView: true,
  servicesView: true,
  patientsView: true,
  passwordChangedAt: true,
  photoVersion: true,
  isActive: true,
  mustChangePassword: true,
  tempPasswordExpiresAt: true,
  tempPasswordSetBy: { select: { name: true } },
  twoFactor: { select: { enabledAt: true } },
  memberships: {
    where: { isActive: true },
    orderBy: { clinic: { name: 'asc' } },
    select: {
      id: true,
      role: true,
      isHolder: true,
      alsoAttends: true,
      joinedAt: true,
      lastAccessAt: true,
      clinic: {
        select: {
          id: true,
          name: true,
          slug: true,
          ...{ onboardingStep: true, onboardingCompletedAt: true },
          ...SITUATION_SELECT,
          twoFactorRequirements: {
            select: { role: true, createdAt: true },
          },
        },
      },
    },
  },
} as const;

/** O que o guard lê de cada sessão. */
const SESSION_SELECT = {
  id: true,
  userId: true,
  persistent: true,
  activeClinicId: true,
  expiresAt: true,
  lastActivityAt: true,
  revokedAt: true,
  signInMethod: true,
  passwordFailures: true,
  codeFailures: true,
  openedAt: true,
  twoFactorDue: true,
  createdAt: true,
  supportAccessId: true,
  user: { select: PERSON_SELECT },
} as const;

export interface SessionListItem {
  id: string;
  current: boolean;
  browser: string | null;
  os: string | null;
  device: string | null;
  ip: string | null;
  createdAt: Date;
  lastActivityAt: Date;
}

/** O registro de um encerramento que vai para a auditoria. */
export interface AuditedEnd {
  person: AuditedPerson;
  action: AuditAction;
  by: 'person' | 'system';
  client: ClientInfo;
}

type SessionRow = Prisma.SessionGetPayload<{ select: typeof SESSION_SELECT }>;
type PersonRow = Prisma.UserGetPayload<{ select: typeof PERSON_SELECT }>;

interface ViewedAccess {
  person: PersonRow;
  support: SupportSession;
}

const signInOf = (row: SessionRow) => ({
  method: row.signInMethod,
  passwordFailures: row.passwordFailures,
  codeFailures: row.codeFailures,
});

/** A pessoa e as clínicas dela, com a situação de cada uma agora. */
function personOf(row: PersonRow) {
  const {
    twoFactor,
    isActive: _isActive,
    mustChangePassword: _mustChange,
    memberships,
    ...user
  } = row;
  return {
    user,
    twoFactorEnabled: Boolean(twoFactor?.enabledAt),
    memberships: memberships.map(({ clinic, ...member }) => {
      const { blockedAt: _blockedAt, subscription: _plan, ...shown } = clinic;
      return {
        ...member,
        clinic: { ...shown, situation: situationOf(clinic) },
      };
    }),
  };
}

/**
 * A sessão do acesso de suporte: tudo é da pessoa vista. O que falta a ela
 * (trocar a senha, aceitar um documento) espera por ela, e nem o bloqueio da
 * clínica barra a entrada.
 */
function viewedSession(
  row: SessionRow,
  { person, support }: ViewedAccess,
): AuthSession {
  const { user, twoFactorEnabled, memberships } = personOf(person);
  const [active] = memberships;
  return {
    ...{ sessionId: row.id, user, signIn: signInOf(row), twoFactorEnabled },
    ...{ memberships, active, permissions: permissionsOf(active) },
    pending: support.expiresAt <= new Date() ? 'SUPPORT_TIME_UP' : null,
    blocked: null,
    openedAt: row.openedAt,
    reopened: row.openedAt > row.createdAt,
    support,
    supportEnded: null,
  };
}

const ttlOf = (persistent: boolean) =>
  persistent ? PERSISTENT_TTL_SECONDS : IDLE_TTL_SECONDS;
const inSeconds = (seconds: number) => new Date(Date.now() + seconds * 1000);

/** As sessões: abrir, ler a cada pedido, renovar, listar e encerrar. */
@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    private readonly legal: LegalService,
    private readonly supportAccess: SupportAccessStore,
  ) {}

  /**
   * Abre a sessão de quem já provou quem é. A entrada vai para a auditoria da
   * plataforma e da clínica, se for uma só: com várias, cada uma registra
   * quando a pessoa a abre. Num navegador novo para a conta, devolve o token do
   * link "não fui eu".
   */
  async open(
    person: AuditedPerson,
    signIn: SignIn,
    persistent: boolean,
    client: ClientInfo,
  ): Promise<{
    sessionId: string;
    tokens: SessionTokens;
    notMeToken: string | null;
  }> {
    const userId = person.id;
    const claims: TokenClaims = { userId, sessionId: randomUUID() };
    const tokens = this.issue(claims, persistent);
    const now = new Date();
    const deviceIdHash = sha256(client.deviceId);
    const twoFactorDue = await this.lacksRequiredTwoFactor(userId);
    const notMeToken = await runAsUser(userId, () =>
      this.prisma.$transaction(async (tx) => {
        const token = (await isNewDevice(tx, userId, deviceIdHash))
          ? randomBytes(32).toString('base64url')
          : null;
        await tx.session.create({
          data: {
            id: claims.sessionId,
            userId,
            tokenHash: sha256(tokens.refreshToken),
            persistent,
            expiresAt: inSeconds(ttlOf(persistent)),
            lastActivityAt: now,
            // Iguais até a página ser aberta de novo.
            createdAt: now,
            openedAt: now,
            twoFactorDue,
            ip: client.ip.slice(0, 64),
            userAgent: client.userAgent.slice(0, 400),
            ...parseUserAgent(client.userAgent),
            signInMethod: signIn.method,
            passwordFailures: signIn.passwordFailures,
            codeFailures: signIn.codeFailures,
            deviceIdHash,
            ...(token && {
              notMeTokenHash: sha256(token),
              notMeExpiresAt: new Date(now.getTime() + NOT_ME_TTL_MS),
            }),
          },
          select: { id: true },
        });
        await tx.user.update({
          where: { id: userId },
          data: { lastLoginAt: now, lastSeenAt: now },
          select: { id: true },
        });
        const { memberships } = person;
        await this.audit.record(
          tx,
          {
            clinicIds:
              memberships.length === 1 ? [memberships[0].clinic.id] : [],
            platform: person.platformRole !== null,
          },
          {
            action: 'access.signed_in',
            actorId: userId,
            details: { ...signIn },
            client,
          },
        );
        return token;
      }),
    );
    return { sessionId: claims.sessionId, tokens, notMeToken };
  }

  /**
   * Quem é o dono do token de acesso, agora. Lê o banco a cada pedido: uma
   * conta ou um vínculo desativado perde o acesso na hora. Só um pedido de quem
   * está usando o sistema (`inUse`) adia o fim da sessão.
   */
  async load(claims: TokenClaims, inUse = true): Promise<AuthSession> {
    const row = await runAsSystem(() =>
      this.prisma.session.findUnique({
        where: { id: claims.sessionId },
        select: SESSION_SELECT,
      }),
    );
    const now = Date.now();
    if (
      !row ||
      row.userId !== claims.userId ||
      row.revokedAt ||
      row.expiresAt.getTime() <= now ||
      !row.user.isActive ||
      (!row.user.platformRole && row.user.memberships.length === 0)
    ) {
      throw sessionEnded();
    }
    if (inUse && now - row.lastActivityAt.getTime() >= ACTIVITY_EVERY_MS) {
      await this.touch(row.id, row.userId, row.persistent);
    }

    const access = row.supportAccessId
      ? await this.supportOf(row.supportAccessId, row.user)
      : null;
    if (access?.viewed) return viewedSession(row, access.viewed);

    const { mustChangePassword } = row.user;
    const { user, twoFactorEnabled, memberships } = personOf(row.user);
    const active =
      memberships.find(({ clinic }) => clinic.id === row.activeClinicId) ??
      (memberships.length === 1 ? memberships[0] : null);
    const supportEnded = access?.ended ?? null;
    let pending: PendingStep | null = null;
    if (supportEnded) pending = 'SUPPORT_ENDED';
    else if (mustChangePassword) pending = 'CHANGE_PASSWORD';
    else if (
      !twoFactorEnabled &&
      (user.platformRole ||
        // A clínica pode ter deixado de exigir depois que a página abriu.
        (row.twoFactorDue && memberships.some(twoFactorRequiredSince)))
    ) {
      pending = 'SETUP_TWO_FACTOR';
    } else if (memberships.length > 0 && !active) pending = 'CHOOSE_CLINIC';
    else if (active?.clinic.situation === 'BLOCKED') pending = 'CLINIC_BLOCKED';
    else if (
      active &&
      !user.platformRole &&
      (await this.legal.isPending({
        userId: user.id,
        clinicId: active.clinic.id,
        isHolder: active.isHolder,
        openedAt: row.openedAt,
      }))
    ) {
      pending = 'ACCEPT_LEGAL';
    }
    return {
      sessionId: row.id,
      user,
      signIn: signInOf(row),
      twoFactorEnabled,
      memberships,
      active,
      permissions: active && permissionsOf(active),
      pending,
      blocked:
        pending === 'CLINIC_BLOCKED' && active
          ? await this.blockOf(active.clinic.id)
          : null,
      openedAt: row.openedAt,
      reopened: row.openedAt > row.createdAt,
      support: null,
      supportEnded,
    };
  }

  /**
   * O acesso de suporte da sessão: a pessoa vista, ou por que ele terminou. O
   * prazo e a pessoa valem na hora, sem esperar a varredura de cada minuto.
   */
  private async supportOf(
    accessId: string,
    staff: PersonRow,
  ): Promise<{ viewed?: ViewedAccess; ended?: SupportEnded } | null> {
    const access = await this.supportAccess.find(accessId);
    if (!access) return null;
    const { clinicId, clinic } = access;
    const last = lastView(access);
    let because = access.endedReason;
    if (!because) {
      const person = await this.viewedPerson(clinicId, last.userId);
      because = endOfAccess(
        {
          expiresAt: access.expiresAt,
          staffIsActive: staff.platformRole !== null,
          memberIsActive: person !== null,
          hasSession: true,
        },
        new Date(),
      );
      if (person && staff.platformRole && !because) {
        const { id, name, email, platformRole } = staff;
        return {
          viewed: {
            person,
            support: {
              accessId,
              clinicId,
              staff: { id, name, email, platformRole },
              reason: access.reason,
              startedAt: access.startedAt,
              expiresAt: access.expiresAt,
              writeUnlockedUntil: access.writeUnlockedUntil,
              wasUnlocked: access.views.some((view) => view.wasUnlocked),
            },
          },
        };
      }
      because ??= 'SESSION_ENDED';
      await this.supportAccess.finish(access, because);
    }
    return {
      ended: {
        ...{ clinicId, clinicName: clinic.name, because },
        viewedAsName: last.user.name,
      },
    };
  }

  /** A pessoa vista, só com a clínica do acesso. */
  private async viewedPerson(
    clinicId: string,
    userId: string,
  ): Promise<PersonRow | null> {
    const person = await runAsSystem(() =>
      this.prisma.user.findUnique({
        where: { id: userId },
        select: PERSON_SELECT,
      }),
    );
    if (!person?.isActive || person.platformRole) return null;
    const memberships = person.memberships.filter(
      ({ clinic }) => clinic.id === clinicId,
    );
    return memberships.length > 0 ? { ...person, memberships } : null;
  }

  private async blockOf(clinicId: string): Promise<AuthSession['blocked']> {
    const clinic = await runAsSystem(() =>
      this.prisma.clinic.findUniqueOrThrow({
        where: { id: clinicId },
        select: {
          blockedAt: true,
          members: {
            where: { isHolder: true },
            select: { user: { select: { name: true } } },
          },
        },
      }),
    );
    // Liberada entre uma leitura e outra: o próximo pedido já a vê aberta.
    if (!clinic.blockedAt) return null;
    return {
      since: clinic.blockedAt,
      holderName: clinic.members.at(0)?.user.name ?? null,
    };
  }

  /** Alguma clínica exige o 2FA do papel da pessoa, e ela não tem. */
  private async lacksRequiredTwoFactor(userId: string): Promise<boolean> {
    const user = await runAsSystem(() =>
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          twoFactor: { select: { enabledAt: true } },
          memberships: {
            where: { isActive: true },
            select: {
              role: true,
              clinic: {
                select: {
                  twoFactorRequirements: {
                    select: { role: true, createdAt: true },
                  },
                },
              },
            },
          },
        },
      }),
    );
    return Boolean(
      user &&
      !user.twoFactor?.enabledAt &&
      user.memberships.some(twoFactorRequiredSince),
    );
  }

  private async touch(
    sessionId: string,
    userId: string,
    persistent: boolean,
  ): Promise<void> {
    const now = new Date();
    await runAsUser(userId, () =>
      this.prisma.$transaction([
        this.prisma.session.updateMany({
          where: { id: sessionId, revokedAt: null },
          data: {
            lastActivityAt: now,
            expiresAt: inSeconds(ttlOf(persistent)),
          },
        }),
        this.prisma.user.updateMany({
          where: { id: userId },
          data: { lastSeenAt: now },
        }),
      ]),
    );
  }

  /**
   * A pessoa abriu ou recarregou a página: a partir daqui, valem as versões dos
   * documentos que já começaram e o 2FA que uma clínica passou a exigir. Quem
   * está com o sistema aberto não para no meio.
   */
  async markOpened(auth: AuthSession): Promise<void> {
    const { sessionId, user, memberships, twoFactorEnabled } = auth;
    await runAsUser(user.id, () =>
      this.prisma.session.updateMany({
        where: { id: sessionId, revokedAt: null },
        data: {
          openedAt: new Date(),
          twoFactorDue:
            !twoFactorEnabled && memberships.some(twoFactorRequiredSince),
        },
      }),
    );
  }

  /**
   * Troca os dois tokens. Cada token de renovação vale uma vez: usar um já
   * trocado, fora da folga, é sinal de cópia, e encerra todas as sessões da
   * pessoa.
   */
  async refresh(
    refreshToken: string | undefined,
    client: ClientInfo,
    inUse = true,
  ): Promise<SessionTokens> {
    const claims = this.tokens.verify('refresh', refreshToken);
    if (!claims || !refreshToken) throw sessionEnded();
    const { sessionId, userId } = claims;
    const hash = sha256(refreshToken);
    const session = await runAsUser(userId, () =>
      this.prisma.session.findUnique({ where: { id: sessionId } }),
    );
    if (
      !session ||
      session.revokedAt ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      throw sessionEnded();
    }
    // Confere a conta e os vínculos, como em qualquer pedido.
    const auth = await this.load(claims, inUse);

    const tokens = this.issue(claims, session.persistent);
    const now = new Date();
    const { count } = await runAsUser(userId, () =>
      this.prisma.session.updateMany({
        where: { id: sessionId, tokenHash: hash, revokedAt: null },
        data: {
          tokenHash: sha256(tokens.refreshToken),
          previousTokenHash: hash,
          rotatedAt: now,
          ...(inUse && {
            lastActivityAt: now,
            expiresAt: inSeconds(ttlOf(session.persistent)),
          }),
        },
      }),
    );
    if (count === 1) return tokens;

    const current = await runAsUser(userId, () =>
      this.prisma.session.findUnique({ where: { id: sessionId } }),
    );
    if (!current || current.revokedAt) throw sessionEnded();
    if (
      current.previousTokenHash === hash &&
      current.rotatedAt &&
      Date.now() - current.rotatedAt.getTime() <= ROTATION_GRACE_MS
    ) {
      throw new DomainException({
        code: ErrorCode.REFRESH_ROTATED,
        message: 'A sessão acabou de ser renovada em outra aba.',
      });
    }
    await this.revokeAll(userId, 'token_reuse', {
      audit: {
        person: loggedIn(auth),
        action: 'access.token_reused',
        by: 'system',
        client,
      },
    });
    throw sessionEnded();
  }

  /**
   * Encerra a sessão de quem clicou em "Sair", mesmo com o token de acesso
   * vencido.
   */
  async logout(accessToken?: string, refreshToken?: string): Promise<void> {
    const options = { ignoreExpiration: true };
    const claims =
      this.tokens.verify('refresh', refreshToken, options) ??
      this.tokens.verify('access', accessToken, options);
    if (claims) await this.revoke(claims.userId, claims.sessionId, 'logout');
  }

  async list(auth: AuthSession): Promise<SessionListItem[]> {
    const rows = await runAsUser(auth.user.id, () =>
      this.prisma.session.findMany({
        where: {
          userId: auth.user.id,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { lastActivityAt: 'desc' },
        select: {
          id: true,
          browser: true,
          os: true,
          device: true,
          ip: true,
          createdAt: true,
          lastActivityAt: true,
        },
      }),
    );
    return rows.map((row) => ({ ...row, current: row.id === auth.sessionId }));
  }

  /** Encerra uma sessão da pessoa. Diz se havia uma aberta com este id. */
  async revoke(
    userId: string,
    sessionId: string,
    reason: string,
    audit?: AuditedEnd,
  ): Promise<boolean> {
    return (await this.end({ id: sessionId, userId }, reason, audit)) > 0;
  }

  /** Encerra todas as sessões da pessoa, menos a que ficar de fora. */
  revokeAll(
    userId: string,
    reason: string,
    { except, audit }: { except?: string; audit?: AuditedEnd } = {},
  ): Promise<number> {
    return this.end(
      { userId, ...(except && { id: { not: except } }) },
      reason,
      audit,
    );
  }

  private end(
    which: { userId: string; id?: string | { not: string } },
    reason: string,
    audit?: AuditedEnd,
  ): Promise<number> {
    return runAsUser(which.userId, () =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.session.updateMany({
          where: { ...which, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: reason },
        });
        if (audit && count > 0) {
          const { person, ...entry } = audit;
          await this.audit.recordAccount(tx, person, {
            ...entry,
            details: { sessions: count },
          });
        }
        return count;
      }),
    );
  }

  /** Escolhe ou troca a clínica em uso nesta sessão. */
  async selectClinic(
    auth: AuthSession,
    clinicId: string,
    client: ClientInfo,
  ): Promise<void> {
    const membership = auth.memberships.find(
      ({ clinic }) => clinic.id === clinicId,
    );
    if (!membership) {
      throw new DomainException({
        code: ErrorCode.FORBIDDEN,
        message: 'Você não tem acesso a esta clínica.',
      });
    }
    // Escolher de novo a clínica que já está aberta não é outra entrada.
    if (auth.active?.clinic.id !== clinicId) {
      await this.openClinic(auth, clinicId, client);
    }
    await this.noteClinicAccess(clinicId, membership.id);
  }

  private openClinic(
    auth: AuthSession,
    clinicId: string,
    client: ClientInfo,
  ): Promise<void> {
    const { method, ...failures } = auth.signIn;
    return runAsUser(auth.user.id, () =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.session.updateMany({
          where: {
            id: auth.sessionId,
            revokedAt: null,
            // Dois cliques juntos registram uma entrada só.
            OR: [
              { activeClinicId: null },
              { activeClinicId: { not: clinicId } },
            ],
          },
          data: { activeClinicId: clinicId },
        });
        if (count === 0) return;
        await this.audit.record(
          tx,
          { clinicIds: [clinicId], platform: false },
          {
            action: 'access.signed_in',
            actorId: auth.user.id,
            // Os erros são do login: só a primeira clínica aberta os mostra.
            details: { method, ...(!auth.active && failures) },
            client,
          },
        );
      }),
    );
  }

  /** O "último acesso" da pessoa na clínica. */
  async noteClinicAccess(clinicId: string, memberId: string): Promise<void> {
    await runAsClinic(clinicId, () =>
      this.prisma.clinicMember.updateMany({
        where: { id: memberId, clinicId },
        data: { lastAccessAt: new Date() },
      }),
    );
  }

  private issue(claims: TokenClaims, persistent: boolean): SessionTokens {
    return {
      accessToken: this.tokens.sign('access', claims, ACCESS_TTL_SECONDS),
      refreshToken: this.tokens.sign('refresh', claims, ttlOf(persistent)),
      ...(persistent && { maxAgeSeconds: PERSISTENT_TTL_SECONDS }),
    };
  }
}

/**
 * Se a conta nunca entrou por este navegador. Valem também as sessões
 * encerradas. A primeira entrada da conta não conta como novidade.
 */
async function isNewDevice(
  tx: Prisma.TransactionClient,
  userId: string,
  deviceIdHash: string,
): Promise<boolean> {
  const find = (hash: string | { not: null }) =>
    tx.session.findFirst({
      where: { userId, deviceIdHash: hash },
      select: { id: true },
    });
  return !(await find(deviceIdHash)) && Boolean(await find({ not: null }));
}
