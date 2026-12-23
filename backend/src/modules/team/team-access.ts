import type { ClinicRole } from '@prisma/client';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { AuthSession, Membership } from '../auth/auth-types';

/** A clínica aberta. As rotas daqui exigem uma. */
export function activeMembership({ active }: AuthSession): Membership {
  if (active) return active;
  throw new DomainException({
    code: ErrorCode.CLINIC_REQUIRED,
    message: 'Escolha a clínica antes de continuar.',
  });
}

/** Convidar, criar, editar, promover, rebaixar e desativar donos: só o titular. */
export function assertCanManage(
  auth: AuthSession,
  ...roles: ClinicRole[]
): void {
  if (!roles.includes('OWNER')) return;
  if (auth.permissions?.['clinic.users'] === 'ALL') return;
  throw new DomainException({
    code: ErrorCode.FORBIDDEN,
    message: 'Só quem é titular da clínica cuida dos donos.',
  });
}

export const teamChanged = () =>
  new DomainException({
    code: ErrorCode.CONFLICT,
    message:
      'A equipe mudou enquanto você editava. Confira a lista e tente de novo.',
  });

export const alreadyInTeam = () =>
  new DomainException({
    code: ErrorCode.ALREADY_EXISTS,
    message: 'Esse e-mail já está na equipe.',
  });

export const inviteInvalid = () =>
  new DomainException({
    code: ErrorCode.INVITE_INVALID,
    message: 'Este convite não vale mais.',
  });
