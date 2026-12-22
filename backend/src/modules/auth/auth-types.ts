import type { ClinicRole } from '@prisma/client';
import type { FastifyRequest } from 'fastify';
import type { PendingStep } from '../../common/access/access.decorators';
import type { StaffRole } from '../../common/context/request-context';
import type { PermissionMap } from '../permissions/permissions';

/** De onde veio o pedido: para a sessão, os limites e os avisos por e-mail. */
export interface ClientInfo {
  ip: string;
  userAgent: string;
}

/** Um vínculo ativo da pessoa com uma clínica. */
export interface Membership {
  id: string;
  role: ClinicRole;
  isHolder: boolean;
  alsoAttends: boolean;
  lastAccessAt: Date | null;
  clinic: { id: string; name: string; slug: string; timezone: string };
}

/** Quem está logado, lido do banco a cada pedido. */
export interface AuthSession {
  sessionId: string;
  user: {
    id: string;
    name: string;
    email: string;
    platformRole: StaffRole | null;
    tempPasswordExpiresAt: Date | null;
    tempPasswordSetBy: { name: string } | null;
  };
  twoFactorEnabled: boolean;
  memberships: Membership[];
  /** O vínculo com a clínica em uso. */
  active: Membership | null;
  /** As permissões na clínica em uso. */
  permissions: PermissionMap | null;
  /** O primeiro passo que falta. */
  pending: PendingStep | null;
}

export type AuthenticatedRequest = FastifyRequest & { auth?: AuthSession };
