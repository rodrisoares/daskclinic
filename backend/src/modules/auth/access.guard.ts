import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import {
  CLOSED_IN_SUPPORT,
  type PendingStep,
  ROUTE_ACCESS,
  type RouteAccess,
  WORKS_READ_ONLY,
} from '../../common/access/access.decorators';
import { setRequestIdentity } from '../../common/context/request-context';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { corsOrigins } from '../../config/cors-origins';
import { reaches } from '../permissions/permissions';
import { isReadOnly } from '../subscription/situation';
import { ACCESS_COOKIE, readCookie } from './auth-cookies';
import { supportClosed } from './auth-messages';
import type {
  AuthenticatedRequest,
  AuthSession,
  SupportSession,
} from './auth-types';
import { SessionService } from './session.service';
import { TokenService } from './token.service';

export const CSRF_HEADER = 'x-csrf-token';
/** O front o manda quando ninguém mexe no sistema há mais de um minuto. */
export const IDLE_HEADER = 'x-idle';
const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

const PENDING_ERRORS: Record<
  PendingStep,
  { code: ErrorCode; message: string }
> = {
  CHANGE_PASSWORD: {
    code: ErrorCode.PASSWORD_CHANGE_REQUIRED,
    message: 'Troque a senha temporária antes de continuar.',
  },
  SETUP_TWO_FACTOR: {
    code: ErrorCode.TWO_FACTOR_SETUP_REQUIRED,
    message: 'Configure a verificação em duas etapas antes de continuar.',
  },
  CHOOSE_CLINIC: {
    code: ErrorCode.CLINIC_REQUIRED,
    message: 'Escolha a clínica antes de continuar.',
  },
  CLINIC_BLOCKED: {
    code: ErrorCode.CLINIC_BLOCKED,
    message: 'Esta clínica está bloqueada.',
  },
  ACCEPT_LEGAL: {
    code: ErrorCode.LEGAL_ACCEPTANCE_REQUIRED,
    message: 'Aceite os documentos da DaskClinic antes de continuar.',
  },
  SUPPORT_TIME_UP: {
    code: ErrorCode.SUPPORT_TIME_UP,
    message: 'O tempo do acesso de suporte acabou. Renove ou encerre.',
  },
  SUPPORT_ENDED: {
    code: ErrorCode.SUPPORT_ENDED,
    message: 'O acesso de suporte terminou.',
  },
};

const forbidden = () =>
  new DomainException({
    code: ErrorCode.FORBIDDEN,
    message: 'Você não tem permissão para fazer isto.',
  });

/**
 * O guard de toda rota, na ordem: a origem do pedido, a sessão, o token do
 * CSRF, o que falta depois do login, a permissão e a situação da clínica. Grava quem pede no contexto
 * do RLS. Uma rota sem acesso declarado não abre.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const access = this.reflector.getAllAndOverride<RouteAccess | undefined>(
      ROUTE_ACCESS,
      [context.getHandler(), context.getClass()],
    );
    if (!access) {
      throw new Error(
        `A rota ${context.getClass().name}.${context.getHandler().name} não diz quem entra: use @Public, @LoggedIn, @RequirePermission ou @PlatformOnly.`,
      );
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const writes = !SAFE_METHODS.has(request.method);

    if (access.kind === 'public') {
      if (writes && !access.anyOrigin) assertOwnOrigin(request);
      if (access.identify) await this.identify(request);
      return true;
    }

    if (writes) assertOwnOrigin(request);
    const auth = await this.authenticate(request);
    if (
      writes &&
      !this.tokens.isCsrfTokenValid(
        csrfSubject(auth),
        request.headers[CSRF_HEADER],
      )
    ) {
      throw csrfInvalid();
    }
    request.auth = auth;
    applyIdentity(auth);
    assertAllowed(access, auth);
    if (writes && auth.support && access.kind !== 'support') {
      const closed = this.reflector.getAllAndOverride<boolean | undefined>(
        CLOSED_IN_SUPPORT,
        [context.getHandler(), context.getClass()],
      );
      assertSupportWrites(closed || access.kind === 'session', auth.support);
    }
    if (writes && access.kind === 'permission') {
      const works = this.reflector.getAllAndOverride<boolean | undefined>(
        WORKS_READ_ONLY,
        [context.getHandler(), context.getClass()],
      );
      if (!works) assertNotReadOnly(auth);
    }
    return true;
  }

  private authenticate(request: FastifyRequest): Promise<AuthSession> {
    const claims = this.tokens.verify(
      'access',
      readCookie(request, ACCESS_COOKIE),
    );
    if (!claims) {
      throw new DomainException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Entre na sua conta para continuar.',
      });
    }
    return this.sessions.load(claims, isInUse(request));
  }

  /** Numa rota pública, uma sessão ruim ou o banco fora não atrapalham. */
  private async identify(request: AuthenticatedRequest): Promise<void> {
    if (!readCookie(request, ACCESS_COOKIE)) return;
    try {
      const auth = await this.authenticate(request);
      request.auth = auth;
      applyIdentity(auth);
    } catch {
      // Segue sem ninguém.
    }
  }
}

/**
 * Se há alguém usando o sistema. O que o front busca sozinho, como o sino, não
 * conta como uso: senão a sessão nunca venceria com a tela aberta.
 */
export function isInUse({ headers }: FastifyRequest): boolean {
  const stream = headers.accept?.includes('text/event-stream');
  return !stream && headers[IDLE_HEADER] === undefined;
}

function assertAllowed(
  access: Exclude<RouteAccess, { kind: 'public' }>,
  auth: AuthSession,
): void {
  const { pending } = auth;
  if (pending && !('allow' in access && access.allow.includes(pending))) {
    throw new DomainException(PENDING_ERRORS[pending]);
  }
  if (access.kind === 'permission') {
    const level = auth.permissions?.[access.key] ?? 'NONE';
    if (!reaches(level, access.minimum)) throw forbidden();
  }
  if (access.kind === 'platform') {
    const role = auth.user.platformRole;
    if (!role || !access.roles.includes(role)) throw forbidden();
  }
  if (access.kind === 'support' && !auth.support && !auth.supportEnded) {
    throw forbidden();
  }
}

/** O que o acesso de suporte grava: nada, até liberar as alterações. */
function assertSupportWrites(
  isClosed: boolean,
  { writeUnlockedUntil }: SupportSession,
): void {
  if (isClosed) throw supportClosed();
  if (writeUnlockedUntil && writeUnlockedUntil.getTime() > Date.now()) return;
  throw new DomainException({
    code: ErrorCode.SUPPORT_READ_ONLY,
    message:
      'Só leitura: libere as alterações na faixa do topo para fazer isso.',
  });
}

/** Sem assinatura válida, a equipe vê tudo e não altera nada. */
export function assertNotReadOnly({ active }: AuthSession): void {
  if (!active) return;
  // Só o acesso de suporte chega aqui com a clínica bloqueada.
  if (active.clinic.situation === 'BLOCKED') {
    throw new DomainException({
      code: ErrorCode.CLINIC_READ_ONLY,
      message: 'A clínica está bloqueada. Dá para ver, mas não alterar.',
    });
  }
  if (!isReadOnly(active.clinic.situation)) return;
  throw new DomainException({
    code: ErrorCode.CLINIC_READ_ONLY,
    message:
      active.clinic.situation === 'CANCELED'
        ? 'A assinatura foi cancelada. Dá para ver, mas não criar nem alterar.'
        : 'A clínica está em somente leitura. Dá para ver, mas não criar nem alterar.',
  });
}

/**
 * Quem ainda precisa trocar a senha, configurar o 2FA ou aceitar um documento
 * não recebe a clínica nem o papel da plataforma: o banco também nega.
 */
function applyIdentity(auth: AuthSession): void {
  const { user, active, pending, support } = auth;
  const blocked = pending !== null && pending !== 'CHOOSE_CLINIC';
  setRequestIdentity({
    userId: user.id,
    ...(!blocked && active && { clinicId: active.clinic.id }),
    ...(!blocked && user.platformRole && { platformRole: user.platformRole }),
    ...(support && {
      support: {
        accessId: support.accessId,
        clinicId: support.clinicId,
        staffId: support.staff.id,
        viewedAsUserId: user.id,
      },
    }),
  });
}

/**
 * De que sai o token do CSRF. No acesso de suporte é outro: uma aba que ficou
 * na conta de antes não grava na de agora, nem o contrário.
 */
export const csrfSubject = ({
  sessionId,
  support,
  user,
}: AuthSession): string =>
  support ? `${sessionId}:${support.accessId}:${user.id}` : sessionId;

const csrfInvalid = () =>
  new DomainException({
    code: ErrorCode.CSRF_INVALID,
    message:
      'Não foi possível confirmar que o pedido veio da DaskClinic. Recarregue a página e tente de novo.',
  });

/**
 * O navegador diz de onde vem toda gravação. Outro site, ou um pedido que não
 * diz a origem, é recusado.
 */
function assertOwnOrigin(request: FastifyRequest): void {
  const { origin } = request.headers;
  const site = request.headers['sec-fetch-site'];
  const own = origin
    ? corsOrigins().includes(origin)
    : site === 'same-origin' || site === 'same-site';
  if (!own || site === 'cross-site') throw csrfInvalid();
}
