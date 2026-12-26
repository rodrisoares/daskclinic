import type { Prisma } from '@prisma/client';
import { byName } from '../../common/utils/by-name';
import type { AuthSession } from '../auth/auth-types';
import { type Week, weekOf } from '../clinic-settings/hours-rules';
import { INJECTABLES } from '../services/initial-categories';

type Tx = Prisma.TransactionClient;

/** A foto do perfil profissional. O endereço dela usa o id do perfil. */
export type ProfessionalPhoto = { version: string } | null;

export const professionalPhoto = (fileId: string | null): ProfessionalPhoto =>
  fileId ? { version: fileId } : null;

export interface Professional {
  id: string;
  memberId: string;
  userId: string;
  /** O da conta. */
  name: string;
  displayName: string;
  specialty: string | null;
  council: string | null;
  color: string;
  photo: ProfessionalPhoto;
  role: 'OWNER' | 'PROFESSIONAL';
  isHolder: boolean;
  isMe: boolean;
  joinedAt: Date;
  showOnline: boolean;
  week: Week;
  /** Só os marcados, também os inativos. */
  serviceIds: string[];
  /** Faz injetáveis e não informou o registro no conselho. */
  missingCouncil: boolean;
}

const PROFILE = {
  ...{ id: true, memberId: true, displayName: true, specialty: true },
  ...{ council: true, color: true, photoFileId: true, showOnline: true },
  member: {
    select: {
      ...{ userId: true, role: true, isHolder: true, joinedAt: true },
      user: { select: { name: true } },
    },
  },
  schedules: { select: { weekday: true, opensAt: true, closesAt: true } },
} as const;

const SERVICE = {
  ...{ id: true, name: true, categoryId: true, isActive: true, kind: true },
} as const;

/** Quem tem agenda agora, por nome, e o que cada pessoa realiza. */
export async function loadProfessionals(
  tx: Tx,
  clinicId: string,
  auth: AuthSession,
) {
  const profiles = await tx.professionalProfile.findMany({
    where: { clinicId, isActive: true },
    select: PROFILE,
  });
  const links = await tx.professionalService.findMany({
    where: { clinicId },
    select: {
      ...{ professionalId: true, serviceId: true, isActive: true },
      ...{ priceCents: true, durationMinutes: true },
    },
  });
  const categories = await tx.serviceCategory.findMany({
    where: { clinicId },
    orderBy: { sortOrder: 'asc' },
    select: { id: true, name: true, sortOrder: true },
  });
  const services = await tx.service.findMany({
    where: { clinicId },
    select: SERVICE,
  });
  const injectables = categories.find(
    ({ sortOrder }) => sortOrder === INJECTABLES,
  )?.id;
  const professionals = profiles
    .map((row): Professional => {
      const mine = new Set(
        links
          .filter((link) => link.isActive && link.professionalId === row.id)
          .map(({ serviceId }) => serviceId),
      );
      const { userId, role, isHolder, joinedAt, user } = row.member;
      return {
        ...{ id: row.id, memberId: row.memberId, userId, name: user.name },
        ...{ displayName: row.displayName, specialty: row.specialty },
        ...{ council: row.council, color: row.color },
        photo: professionalPhoto(row.photoFileId),
        role: role === 'OWNER' ? role : 'PROFESSIONAL',
        ...{ isHolder, isMe: userId === auth.user.id, joinedAt },
        showOnline: row.showOnline,
        week: weekOf(row.schedules),
        serviceIds: [...mine],
        missingCouncil:
          row.council === null &&
          services.some(
            ({ id, isActive, categoryId }) =>
              isActive && categoryId === injectables && mine.has(id),
          ),
      };
    })
    .sort(byName(({ displayName }) => displayName));
  return {
    professionals,
    links,
    categories: categories.map(({ id, name }) => ({ id, name })),
    services: services.sort(byName(({ name }) => name)),
  };
}
