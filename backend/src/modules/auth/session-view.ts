import type { ClinicRole, ListView, Theme } from '@prisma/client';
import type { PendingStep } from '../../common/access/access.decorators';
import type { StaffRole } from '../../common/context/request-context';
import type { PermissionMap } from '../permissions/permissions';
import type { Situation } from '../subscription/situation';
import {
  type AuthSession,
  type Membership,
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
    passwordChangedAt: Date | null;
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
  /** Vai no `X-CSRF-Token` de toda gravação. */
  csrfToken: string;
}

const clinicView = (membership: Membership): ClinicView => {
  const { id: _id, clinic, ...member } = membership;
  const { twoFactorRequirements: _requirements, ...shown } = clinic;
  return {
    ...shown,
    ...member,
    twoFactorRequiredSince: twoFactorRequiredSince(membership),
  };
};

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
      passwordChangedAt: user.passwordChangedAt,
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
    csrfToken,
  };
}
