import type { ClinicRole, ListView, Theme } from '@prisma/client';
import type { PendingStep } from '../../common/access/access.decorators';
import type { StaffRole } from '../../common/context/request-context';
import type { PermissionMap } from '../permissions/permissions';
import type { AuthSession, Membership } from './auth-types';

interface ClinicView {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  role: ClinicRole;
  isHolder: boolean;
  alsoAttends: boolean;
  joinedAt: Date;
  lastAccessAt: Date | null;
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
    passwordChangedAt: Date | null;
  };
  twoFactorEnabled: boolean;
  /** O passo que falta, com a tela dele, antes de usar o sistema. */
  pending: PendingStep | null;
  /** A senha temporária que falta trocar. */
  tempPassword: { expiresAt: Date | null; setByName: string | null } | null;
  clinics: ClinicView[];
  activeClinicId: string | null;
  permissions: PermissionMap | null;
  /** Vai no `X-CSRF-Token` de toda gravação. */
  csrfToken: string;
}

const clinicView = ({
  clinic,
  id: _id,
  ...member
}: Membership): ClinicView => ({
  ...clinic,
  ...member,
});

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
      passwordChangedAt: user.passwordChangedAt,
    },
    twoFactorEnabled: auth.twoFactorEnabled,
    pending: auth.pending,
    tempPassword:
      auth.pending === 'CHANGE_PASSWORD'
        ? {
            expiresAt: user.tempPasswordExpiresAt,
            setByName: user.tempPasswordSetBy?.name ?? null,
          }
        : null,
    clinics: auth.memberships.map(clinicView),
    activeClinicId: auth.active?.clinic.id ?? null,
    permissions: auth.permissions,
    csrfToken,
  };
}
