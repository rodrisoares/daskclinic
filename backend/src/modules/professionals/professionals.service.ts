import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { fieldError } from '../../common/errors/field-error';
import { byName } from '../../common/utils/by-name';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuditAction } from '../audit/audit-actions';
import { AuditService } from '../audit/audit.service';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import {
  readInClinic,
  type Saving,
  saveInClinic,
} from '../clinic-settings/clinic-saving';
import { type Week, weekOf } from '../clinic-settings/hours-rules';
import { fitsWait, WAIT_MESSAGE } from '../services/service-fields';
import { activeMembership } from '../team/team-access';
import type { UpdateProfessionalDto } from './professionals.dto';
import { loadProfessionals, type Professional } from './professionals-view';
import { assertSchedule, clinicWeek, saveDays } from './work-schedule';

export interface ProfessionalsView {
  /** Quem tem agenda agora, por nome. */
  professionals: Professional[];
  /** Sempre as 5, na ordem fixa. */
  categories: { id: string; name: string }[];
  /** Ativos e inativos, por nome. */
  services: {
    id: string;
    name: string;
    categoryId: string;
    isActive: boolean;
    /** Quem tem um valor próprio, também guardado de um serviço desmarcado. */
    own: {
      professionalId: string;
      priceCents: number | null;
      durationMinutes: number | null;
    }[];
  }[];
  clinicWeek: Week;
}

/** O perfil em que se mexe: o que os donos abriram, ou o de quem pede. */
export type ProfileTarget = { id: string } | { memberId: string };

const FIELDS = {
  ...{ displayName: true, specialty: true, council: true },
  ...{ color: true, showOnline: true },
} as const;
const FIELD_NAMES = Object.keys(FIELDS) as (keyof typeof FIELDS)[];

const CURRENT = {
  ...{ id: true, photoFileId: true, ...FIELDS },
  schedules: { select: { weekday: true, opensAt: true, closesAt: true } },
} as const;

/** Quem atende: o perfil, a grade e os serviços que realiza. */
@Injectable()
export class ProfessionalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  view(auth: AuthSession): Promise<ProfessionalsView> {
    const clinicId = activeMembership(auth).clinic.id;
    return readInClinic(this.prisma, clinicId, async (tx) => {
      const { professionals, links, categories, services } =
        await loadProfessionals(tx, clinicId, auth);
      const shown = new Set(professionals.map(({ id }) => id));
      const own = links.filter(
        ({ professionalId, priceCents, durationMinutes }) =>
          shown.has(professionalId) &&
          (priceCents !== null || durationMinutes !== null),
      );
      return {
        ...{ professionals, categories },
        services: services.map(({ id, name, categoryId, isActive }) => ({
          ...{ id, name, categoryId, isActive },
          own: own
            .filter(({ serviceId }) => serviceId === id)
            .map(({ professionalId, priceCents, durationMinutes }) => ({
              ...{ professionalId, priceCents, durationMinutes },
            })),
        })),
        clinicWeek: await clinicWeek(tx, clinicId),
      };
    });
  }

  async update(
    auth: AuthSession,
    target: ProfileTarget,
    body: UpdateProfessionalDto,
    client: ClientInfo,
  ): Promise<void> {
    await saveInClinic(this.prisma, auth, client, (saving) =>
      this.updateWithin(saving, target, body),
    );
  }

  /** Dentro de uma gravação que já começou. */
  async updateWithin(
    saving: Saving,
    target: ProfileTarget,
    { week = [], ...body }: UpdateProfessionalDto,
  ): Promise<void> {
    const { tx, clinicId } = saving;
    const { schedules, ...current } = await findProfile(saving, target);
    const professionalId = current.id;
    if (week.length > 0) {
      assertSchedule(week, await clinicWeek(tx, clinicId));
    }
    const changed = FIELD_NAMES.filter(
      (name) => body[name] !== undefined && body[name] !== current[name],
    );
    if (changed.length > 0) {
      await tx.professionalProfile.updateMany({
        where: { id: professionalId, clinicId },
        data: Object.fromEntries(changed.map((name) => [name, body[name]])),
      });
    }
    const changes = {
      ...Object.fromEntries(
        changed.map((name) => [
          name,
          { from: current[name], to: body[name] ?? null },
        ]),
      ),
      ...(await saveServices(saving, professionalId, body)),
    };
    const about = {
      id: professionalId,
      displayName: body.displayName ?? current.displayName,
    };
    if (Object.keys(changes).length > 0) {
      await this.record(saving, 'professional.changed', about, changes);
    }
    const days = await saveDays(
      tx,
      { clinicId, professionalId },
      weekOf(schedules),
      week,
    );
    if (Object.keys(days).length > 0) {
      await this.record(saving, 'professional.schedule_changed', about, {
        week: days,
      });
    }
  }

  record(
    { tx, clinicId, auth, client }: Saving,
    action: AuditAction,
    { id, displayName }: { id: string; displayName: string },
    changes: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record(
      tx,
      { clinicIds: [clinicId], platform: false },
      {
        ...{ action, actorId: auth.user.id, client, changes },
        entity: { type: 'ProfessionalProfile', id },
        details: { name: displayName },
      },
    );
  }
}

export const doesNotAttend = () =>
  new DomainException({
    code: ErrorCode.FORBIDDEN,
    message: 'Você não tem permissão para fazer isto.',
  });

/** Só quem tem agenda agora. */
export async function findProfile(
  { tx, clinicId }: Saving,
  target: ProfileTarget,
) {
  const profile = await tx.professionalProfile.findFirst({
    where: { ...target, clinicId, isActive: true },
    select: CURRENT,
  });
  if (profile) return profile;
  if ('memberId' in target) throw doesNotAttend();
  throw new DomainException({
    code: ErrorCode.NOT_FOUND,
    message: 'Esta pessoa não foi encontrada entre os profissionais.',
  });
}

/**
 * Marca e desmarca serviços. O desmarcado guarda os valores e a versão do
 * protocolo, e volta com eles.
 */
async function saveServices(
  { tx, clinicId }: Saving,
  professionalId: string,
  { addServiceIds = [], removeServiceIds = [] }: UpdateProfessionalDto,
): Promise<Prisma.InputJsonObject> {
  if (addServiceIds.length + removeServiceIds.length === 0) return {};
  const services = await tx.service.findMany({
    where: { clinicId },
    select: {
      ...{ id: true, name: true },
      ...{ waitStartMinutes: true, waitDurationMinutes: true },
    },
  });
  const byId = new Map(services.map((service) => [service.id, service]));
  if (addServiceIds.some((id) => !byId.has(id))) {
    throw fieldError('addServiceIds', 'Este serviço não está na lista.');
  }
  const links = await tx.professionalService.findMany({
    where: { clinicId, professionalId },
    select: { serviceId: true, isActive: true, durationMinutes: true },
  });
  const from = new Set(
    links.filter(({ isActive }) => isActive).map(({ serviceId }) => serviceId),
  );
  const to = new Set([...from, ...addServiceIds]);
  removeServiceIds.forEach((id) => to.delete(id));
  const added = [...to].filter((id) => !from.has(id));
  const removed = [...from].filter((id) => !to.has(id));
  if (added.length + removed.length === 0) return {};
  const known = links.filter(({ serviceId }) => added.includes(serviceId));
  for (const { serviceId, durationMinutes } of known) {
    const service = byId.get(serviceId);
    // A espera do serviço pode ter mudado enquanto ele estava desmarcado.
    if (service && !fitsWait(service, durationMinutes)) {
      throw fieldError('addServiceIds', `${service.name}: ${WAIT_MESSAGE}`);
    }
  }
  const turn = (ids: string[], isActive: boolean) =>
    tx.professionalService.updateMany({
      where: { clinicId, professionalId, serviceId: { in: ids } },
      data: { isActive },
    });
  await turn(removed, false);
  await turn(added, true);
  const fresh = added.filter(
    (id) => !known.some(({ serviceId }) => serviceId === id),
  );
  if (fresh.length > 0) {
    await tx.professionalService.createMany({
      data: fresh.map((serviceId) => ({ clinicId, professionalId, serviceId })),
    });
  }
  const names = (ids: Set<string>) =>
    [...ids].map((id) => byId.get(id)?.name ?? '').sort(byName((name) => name));
  return { services: { from: names(from), to: names(to) } };
}
