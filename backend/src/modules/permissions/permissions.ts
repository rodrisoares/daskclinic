import type { ClinicRole } from '@prisma/client';
import {
  PERMISSION_KEYS,
  PERMISSION_LEVELS,
  PERMISSIONS,
  type PermissionKey,
  type PermissionLevel,
  type PermissionRow,
} from './permission-catalog';

/** O vínculo de quem pede: o que decide as permissões. */
export interface PermissionSubject {
  role: ClinicRole;
  isHolder: boolean;
  alsoAttends: boolean;
}

export type PermissionMap = Readonly<Record<PermissionKey, PermissionLevel>>;

function levelOf(
  row: PermissionRow,
  { role, isHolder, alsoAttends }: PermissionSubject,
): PermissionLevel {
  if (role === 'RECEPTION') return row.reception.level;
  if (role === 'PROFESSIONAL') return row.professional.level;
  if (row.ownerMustAttend && !alsoAttends) return 'NONE';
  return isHolder ? (row.holder ?? row.owner) : row.owner;
}

/** As permissões de uma pessoa numa clínica: o padrão do papel dela. */
export function permissionsOf(subject: PermissionSubject): PermissionMap {
  return Object.fromEntries(
    PERMISSION_KEYS.map((key) => [key, levelOf(PERMISSIONS[key], subject)]),
  ) as Record<PermissionKey, PermissionLevel>;
}

/** O nível alcança o mínimo pedido? */
export function reaches(
  level: PermissionLevel,
  minimum: PermissionLevel,
): boolean {
  return PERMISSION_LEVELS.indexOf(level) >= PERMISSION_LEVELS.indexOf(minimum);
}
