import type { ClinicRole, ListView, PatientsView, Theme } from '@prisma/client';
import type { PendingStep } from '../../common/access/access.decorators';
import type { StaffRole } from '../../common/context/request-context';
import type { PermissionMap } from '../permissions/permissions';
import { isReadOnly, type Situation } from '../subscription/situation';
import { renewUntil } from '../support-access/support-access-rules';
import {
  type AuthSession,
  type Membership,
  type SupportEnded,
  twoFactorRequiredSince,
} from './auth-types';

interface ClinicView {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  /** Em READ_ONLY e CANCELED, a API recusa as alterações da clínica. */
  situation: Situation;
  role: ClinicRole;
  isHolder: boolean;
  alsoAttends: boolean;
  joinedAt: Date;
  lastAccessAt: Date | null;
  /** Desde quando a clínica exige o 2FA do papel da pessoa. */
  twoFactorRequiredSince: Date | null;
  /** Onde o passo a passo parou, só para quem o faz. `null`: terminado. */
  onboardingStep: number | null;
}

/** Os prazos vão em segundos: o relógio do aparelho pode estar errado. */
export interface SupportView {
  accessId: string;
  clinicId: string;
  staffName: string;
  staffRole: StaffRole;
  reason: string;
  /** Desde que o acesso começou. */
  usedSeconds: number;
  /** 0: o tempo acabou. */
  secondsLeft: number;
  /** Até quando dá para renovar. */
  renewSecondsLeft: number;
  /** 0: só leitura. */
  unlockedSecondsLeft: number;
  /** As alterações já foram liberadas neste acesso. */
  wasUnlocked: boolean;
  /** Bloqueada, cancelada ou em somente leitura, a clínica não se altera. */
  canUnlock: boolean;
}

/** O que o front sabe de quem entrou. */
export interface SessionView {
  user: {
    id: string;
    name: string;
    email: string;
    /** Só os números, com o DDD. */
    phone: string | null;
    platformRole: StaffRole | null;
    theme: Theme;
    /** `null`: ainda não escolheu, e vale a largura da janela. */
    sidebarCollapsed: boolean | null;
    /** Como a lista de usuários abre. */
    teamView: ListView;
    clinicsView: ListView;
    servicesView: ListView;
    patientsView: PatientsView;
    passwordChangedAt: Date | null;
    /** A foto fica em `/people/<id>/photo?v=<versão>`. */
    photoVersion: string | null;
  };
  twoFactorEnabled: boolean;
  /** O passo que falta, com a tela dele, antes de usar o sistema. */
  pending: PendingStep | null;
  /** Falta configurar o 2FA, e o login já passou: a API pede a senha de novo. */
  setupNeedsPassword: boolean;
  /** A senha temporária que falta trocar. */
  tempPassword: { expiresAt: Date | null; setByName: string | null } | null;
  /** A clínica em uso foi bloqueada. */
  blocked: AuthSession['blocked'];
  clinics: ClinicView[];
  activeClinicId: string | null;
  permissions: PermissionMap | null;
  /** O acesso de suporte em andamento: o resto é da pessoa vista. */
  support: SupportView | null;
  /** O acesso de suporte que terminou, até a tela dizer que já sabe. */
  supportEnded: SupportEnded | null;
  /** Vai no `X-CSRF-Token` de toda gravação. */
  csrfToken: string;
}

const clinicView = (membership: Membership): ClinicView => {
  const { id: _id, clinic, ...member } = membership;
  const {
    twoFactorRequirements: _requirements,
    onboardingStep,
    onboardingCompletedAt,
    ...shown
  } = clinic;
  return {
    ...shown,
    ...member,
    twoFactorRequiredSince: twoFactorRequiredSince(membership),
    onboardingStep:
      member.isHolder && !onboardingCompletedAt ? onboardingStep : null,
  };
};

const secondsUntil = (date: Date | null) =>
  date ? Math.max(0, Math.ceil((date.getTime() - Date.now()) / 1000)) : 0;

function supportView({ support, active }: AuthSession): SupportView | null {
  if (!support || !active) return null;
  const { accessId, clinicId, staff, reason, startedAt, expiresAt } = support;
  const { situation } = active.clinic;
  return {
    ...{ accessId, clinicId, reason },
    staffName: staff.name,
    staffRole: staff.platformRole,
    usedSeconds: Math.floor((Date.now() - startedAt.getTime()) / 1000),
    secondsLeft: secondsUntil(expiresAt),
    renewSecondsLeft: secondsUntil(renewUntil(expiresAt)),
    unlockedSecondsLeft: secondsUntil(support.writeUnlockedUntil),
    wasUnlocked: support.wasUnlocked,
    canUnlock: situation !== 'BLOCKED' && !isReadOnly(situation),
  };
}

export function sessionView(auth: AuthSession, csrfToken: string): SessionView {
  const { user } = auth;
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      platformRole: user.platformRole,
      theme: user.theme,
      sidebarCollapsed: user.sidebarCollapsed,
      teamView: user.teamView,
      clinicsView: user.clinicsView,
      servicesView: user.servicesView,
      patientsView: user.patientsView,
      passwordChangedAt: user.passwordChangedAt,
      photoVersion: user.photoVersion,
    },
    twoFactorEnabled: auth.twoFactorEnabled,
    pending: auth.pending,
    setupNeedsPassword: auth.pending === 'SETUP_TWO_FACTOR' && auth.reopened,
    tempPassword:
      auth.pending === 'CHANGE_PASSWORD'
        ? {
            expiresAt: user.tempPasswordExpiresAt,
            setByName: user.tempPasswordSetBy?.name ?? null,
          }
        : null,
    blocked: auth.blocked,
    clinics: auth.memberships.map(clinicView),
    activeClinicId: auth.active?.clinic.id ?? null,
    permissions: auth.permissions,
    support: supportView(auth),
    supportEnded: auth.supportEnded,
    csrfToken,
  };
}
