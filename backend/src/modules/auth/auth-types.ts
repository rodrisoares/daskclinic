import type {
  ClinicRole,
  ListView,
  PatientsView,
  SupportEndReason,
  Theme,
} from '@prisma/client';
import type { FastifyRequest } from 'fastify';
import type { PendingStep } from '../../common/access/access.decorators';
import type { StaffRole } from '../../common/context/request-context';
import type { AuditedPerson } from '../audit/audit.service';
import type { PermissionMap } from '../permissions/permissions';
import type { Situation } from '../subscription/situation';

/** De onde veio o pedido: para a sessão, os limites e os avisos por e-mail. */
export interface ClientInfo {
  /** O endereço inteiro: o que fica guardado. */
  ip: string;
  /** O que conta nos limites: no IPv6, a rede toda. */
  network: string;
  userAgent: string;
  /** O cookie do navegador, que diz se a conta já entrou por ele. */
  deviceId: string;
}

/** Um vínculo ativo da pessoa com uma clínica. */
export interface Membership {
  id: string;
  role: ClinicRole;
  isHolder: boolean;
  alsoAttends: boolean;
  joinedAt: Date;
  lastAccessAt: Date | null;
  clinic: {
    id: string;
    name: string;
    slug: string;
    timezone: string;
    /** A situação da assinatura, ou o bloqueio, neste momento. */
    situation: Situation;
    /** O passo a passo inicial: onde está, e quando terminou. */
    onboardingStep: number;
    onboardingCompletedAt: Date | null;
    /** Os papéis que precisam do 2FA aqui, e desde quando. */
    twoFactorRequirements: { role: ClinicRole; createdAt: Date }[];
  };
}

/** Desde quando a clínica exige o 2FA do papel da pessoa, se exige. */
export const twoFactorRequiredSince = ({
  role,
  clinic,
}: Pick<Membership, 'role'> & {
  clinic: Pick<Membership['clinic'], 'twoFactorRequirements'>;
}): Date | null =>
  clinic.twoFactorRequirements.find((item) => item.role === role)?.createdAt ??
  null;

/** Como a pessoa entrou, para a auditoria. */
export interface SignIn {
  method: 'PASSWORD' | 'APP_CODE' | 'RECOVERY_CODE';
  /** Quantas vezes errou antes de entrar. */
  passwordFailures: number;
  codeFailures: number;
}

/** Quem está logado, lido do banco a cada pedido. */
export interface AuthSession {
  sessionId: string;
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    platformRole: StaffRole | null;
    theme: Theme;
    sidebarCollapsed: boolean | null;
    teamView: ListView;
    clinicsView: ListView;
    servicesView: ListView;
    patientsView: PatientsView;
    passwordChangedAt: Date | null;
    tempPasswordExpiresAt: Date | null;
    tempPasswordSetBy: { name: string } | null;
    photoVersion: string | null;
  };
  signIn: Omit<SignIn, 'method'> & { method: string | null };
  twoFactorEnabled: boolean;
  memberships: Membership[];
  /** O vínculo com a clínica em uso. */
  active: Membership | null;
  /** As permissões na clínica em uso. */
  permissions: PermissionMap | null;
  /** O primeiro passo que falta. */
  pending: PendingStep | null;
  /** Quando a clínica em uso foi bloqueada, e quem recebeu o motivo. */
  blocked: { since: Date; holderName: string | null } | null;
  /** Quando a página foi aberta pela última vez. */
  openedAt: Date;
  /** A página foi aberta de novo depois do login. */
  reopened: boolean;
  /**
   * O acesso de suporte em andamento. Com ele, o `user`, a clínica e as
   * permissões são os da pessoa vista, e quem está logado fica no `staff`.
   */
  support: SupportSession | null;
  /** O acesso que terminou, até a tela saber. */
  supportEnded: SupportEnded | null;
}

export interface SupportSession {
  accessId: string;
  clinicId: string;
  staff: {
    id: string;
    name: string;
    email: string;
    platformRole: StaffRole;
  };
  reason: string;
  startedAt: Date;
  expiresAt: Date;
  writeUnlockedUntil: Date | null;
  /** Em algum momento do acesso, mesmo que não agora. */
  wasUnlocked: boolean;
}

export interface SupportEnded {
  clinicId: string;
  clinicName: string;
  viewedAsName: string;
  because: SupportEndReason;
}

/** Quem está logado de verdade, também no acesso de suporte. */
export const loggedIn = (auth: AuthSession): AccountPerson =>
  auth.support
    ? { ...auth.support.staff, memberships: [] }
    : accountPerson(auth);

/** O atendente não vê os valores da clínica, nem vendo como um dono. */
export const hidesValues = ({ support }: AuthSession): boolean =>
  support?.staff.platformRole === 'ATTENDANT';

/** Quem recebe um aviso de segurança: no e-mail e no sino de cada clínica. */
export interface AccountPerson extends AuditedPerson {
  email: string;
  memberships: readonly { clinic: { id: string; timezone: string } }[];
}

/** A pessoa logada, como a auditoria e os avisos a recebem. */
export const accountPerson = ({
  user,
  memberships,
}: AuthSession): AccountPerson => ({
  id: user.id,
  email: user.email,
  platformRole: user.platformRole,
  memberships,
});

export type AuthenticatedRequest = FastifyRequest & { auth?: AuthSession };
