import type { ClinicRole } from '@prisma/client';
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
  lastAccessAt: Date | null;
}

/** O que o front sabe de quem entrou. */
export interface SessionView {
  user: {
    id: string;
    name: string;
    email: string;
    platformRole: StaffRole | null;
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
  const { id, name, email, platformRole } = auth.user;
  return {
    user: { id, name, email, platformRole },
    twoFactorEnabled: auth.twoFactorEnabled,
    pending: auth.pending,
    tempPassword:
      auth.pending === 'CHANGE_PASSWORD'
        ? {
            expiresAt: auth.user.tempPasswordExpiresAt,
            setByName: auth.user.tempPasswordSetBy?.name ?? null,
          }
        : null,
    clinics: auth.memberships.map(clinicView),
    activeClinicId: auth.active?.clinic.id ?? null,
    permissions: auth.permissions,
    csrfToken,
  };
}
