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
  authorOf,
  readInClinic,
  type Saving,
  saveInClinic,
} from '../clinic-settings/clinic-saving';
import { PROTOCOLS_LINK } from '../notifications/notification-types';
import { NotificationsService } from '../notifications/notifications.service';
import {
  findVersion,
  versionMissing,
  writeVersion,
} from '../professionals/own-protocol';
import type { OwnProtocolDto } from '../professionals/professionals.dto';
import { activeMembership } from '../team/team-access';
import {
  LIST_ITEM,
  listItem,
  type ServicesView,
  type ServiceView,
  WHOLE_SERVICE,
  wholeService,
} from './catalog-view';
import { nameKeys } from './name-keys';
import {
  agendaPeople,
  performersByService,
  savePerformers,
  servicePeople,
} from './performers';
import {
  mergeSteps,
  protocolColumns,
  stepTexts,
  storedSteps,
} from './protocol';
import {
  changedFields,
  filledFields,
  nextFields,
  only,
  SERVICE_FIELDS,
  type ServiceField,
  type ServiceFields,
} from './service-fields';
import type {
  CreateServiceDto,
  UpdateProtocolDto,
  UpdateServiceDto,
} from './services.dto';

/** O catálogo de serviços da clínica. */
@Injectable()
export class ServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  list(auth: AuthSession): Promise<ServicesView> {
    const clinicId = activeMembership(auth).clinic.id;
    return readInClinic(this.prisma, clinicId, async (tx) => {
      const categories = await tx.serviceCategory.findMany({
        where: { clinicId },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true },
      });
      const services = await tx.service.findMany({
        where: { clinicId },
        select: LIST_ITEM,
      });
      const professionals = await agendaPeople(tx, clinicId);
      const performersOf = await performersByService(
        ...([tx, clinicId, professionals] as const),
      );
      return {
        professionals,
        categories: categories.map(({ id, name }) => ({ id, name })),
        services: services
          .map((row) => listItem(row, performersOf(row.id)))
          .sort(byName(({ name }) => name)),
      };
    });
  }

  async view(auth: AuthSession, id: string): Promise<ServiceView> {
    const clinicId = activeMembership(auth).clinic.id;
    return readInClinic(this.prisma, clinicId, async (tx) => {
      const service = await tx.service.findFirst({
        where: { id, clinicId },
        select: WHOLE_SERVICE,
      });
      if (!service) throw notFound();
      const professionals = await servicePeople(
        tx,
        { clinicId, serviceId: id },
        service.kind === 'PROCEDURE' ? storedSteps(service.protocolSteps) : [],
        auth,
      );
      return wholeService(service, professionals);
    });
  }

  async create(
    auth: AuthSession,
    body: CreateServiceDto,
    client: ClientInfo,
  ): Promise<ServiceView> {
    const id = await this.save(auth, client, (saving) =>
      this.createWithin(saving, body),
    );
    return this.view(auth, id);
  }

  /** Dentro de uma gravação que já começou. Devolve o id. */
  async createWithin(
    saving: Saving,
    { protocolSteps, professionals, ...body }: CreateServiceDto,
  ): Promise<string> {
    const { tx, clinicId, auth } = saving;
    const next = nextFields(body);
    const steps = mergeSteps([], protocolSteps ?? []);
    if (steps.length > 0 && next.kind !== 'PROCEDURE') {
      throw fieldError('protocolSteps', ONLY_PROCEDURES);
    }
    const category = await categoryName(saving, next.categoryId);
    await assertNameFree(saving, next.name);
    const created = await tx.service.create({
      data: {
        ...{ ...next, clinicId },
        deactivatedAt: next.isActive ? null : new Date(),
        ...(steps.length > 0 && protocolColumns(steps, authorOf(auth))),
      },
      select: { id: true },
    });
    const people = await savePerformers(
      saving,
      { ...next, id: created.id, isWaitNew: false },
      professionals ?? [],
    );
    await this.record(saving, 'service.created', created.id, next.name, {
      ...changesOf(filledFields(next), {}, { ...next, categoryId: category }),
      ...(steps.length > 0 && {
        protocolSteps: { from: null, to: stepTexts(steps) },
      }),
      ...(people.length > 0 && { professionals: people }),
    });
    return created.id;
  }

  async update(
    auth: AuthSession,
    id: string,
    body: UpdateServiceDto,
    client: ClientInfo,
  ): Promise<ServiceView> {
    await this.save(auth, client, (saving) =>
      this.updateWithin(saving, id, body),
    );
    return this.view(auth, id);
  }

  /** Dentro de uma gravação que já começou. */
  async updateWithin(
    saving: Saving,
    id: string,
    { professionals, ...body }: UpdateServiceDto,
  ): Promise<void> {
    const { tx, clinicId } = saving;
    const current = await tx.service.findFirst({
      where: { id, clinicId },
      select: SERVICE_FIELDS,
    });
    if (!current) throw notFound();
    const next = nextFields(body, current);
    const changed = changedFields(current, next);
    const [from, to] = [{ ...current }, { ...next }];
    if (changed.includes('categoryId')) {
      to.categoryId = await categoryName(saving, next.categoryId);
      from.categoryId = await categoryName(saving, current.categoryId);
    }
    if (changed.includes('name')) {
      await assertNameFree(saving, next.name, id);
    }
    const turned = changed.includes('isActive');
    if (changed.length > 0) {
      await tx.service.updateMany({
        where: { id, clinicId },
        data: {
          ...only(next, changed),
          ...(turned && { deactivatedAt: next.isActive ? null : new Date() }),
        },
      });
    }
    const people = await savePerformers(
      saving,
      {
        ...{ ...next, id },
        isWaitNew:
          changed.includes('waitStartMinutes') ||
          changed.includes('waitDurationMinutes'),
      },
      professionals ?? [],
    );
    // Inativar tira do link: as duas mudanças ficam no mesmo registro.
    const status = changed.filter(
      (field) =>
        turned &&
        (field === 'isActive' || (field === 'showOnline' && !next.isActive)),
    );
    const rest = changed.filter((field) => !status.includes(field));
    if (status.length > 0) {
      await this.record(
        saving,
        next.isActive ? 'service.reactivated' : 'service.deactivated',
        ...([id, next.name, changesOf(status, from, to)] as const),
      );
    }
    if (rest.length > 0 || people.length > 0) {
      const changes = {
        ...changesOf(rest, from, to),
        ...(people.length > 0 && { professionals: people }),
      };
      await this.record(saving, 'service.changed', id, next.name, changes);
    }
  }

  async updateProtocol(
    auth: AuthSession,
    id: string,
    { steps: wanted }: UpdateProtocolDto,
    client: ClientInfo,
  ): Promise<ServiceView> {
    await this.save(auth, client, async (saving) => {
      const { tx, clinicId } = saving;
      const service = await tx.service.findFirst({
        where: { id, clinicId },
        select: { name: true, kind: true, protocolSteps: true },
      });
      if (!service) throw notFound();
      if (service.kind !== 'PROCEDURE') {
        throw fieldError('steps', ONLY_PROCEDURES);
      }
      const current = storedSteps(service.protocolSteps);
      const steps = mergeSteps(current, wanted);
      const [from, to] = [stepTexts(current), stepTexts(steps)];
      if (JSON.stringify(from) === JSON.stringify(to)) return;
      await tx.service.updateMany({
        where: { id, clinicId },
        data: protocolColumns(steps, authorOf(auth)),
      });
      await this.record(saving, 'service.protocol_changed', id, service.name, {
        protocolSteps: { from, to },
      });
      if (steps.length > 0) await this.tellVersions(saving, id, service.name);
    });
    return this.view(auth, id);
  }

  /** Os donos editam a versão de alguém, sem aviso para a pessoa. */
  async updateVersion(
    auth: AuthSession,
    {
      serviceId,
      professionalId,
    }: { serviceId: string; professionalId: string },
    { steps, seenAt }: OwnProtocolDto,
    client: ClientInfo,
  ): Promise<ServiceView> {
    await this.save(auth, client, async (saving) => {
      await assertHasAgenda(saving, professionalId);
      const ids = { professionalId, serviceId };
      const target = await findVersion(saving, ids, {
        evenInactive: true,
        seenAt,
      });
      if (target.ownSteps.length === 0) throw versionMissing();
      await writeVersion(this.audit, saving, target, steps);
    });
    return this.view(auth, serviceId);
  }

  private save<T>(
    auth: AuthSession,
    client: ClientInfo,
    run: (saving: Saving) => Promise<T>,
  ): Promise<T> {
    return saveInClinic(this.prisma, auth, client, run);
  }

  /** Quem tem versão própria confere a sua. Quem mudou só vê o selo. */
  private async tellVersions(
    { tx, clinicId, auth }: Saving,
    serviceId: string,
    serviceName: string,
  ): Promise<void> {
    const rows = await tx.professionalService.findMany({
      where: {
        ...{ clinicId, serviceId, isActive: true },
        protocolUpdatedAt: { not: null },
        professional: { isActive: true },
      },
      select: {
        professional: { select: { member: { select: { userId: true } } } },
      },
    });
    const change = `mudou o protocolo de ${serviceName}. Confira a sua versão.`;
    for (const { professional } of rows) {
      const { userId } = professional.member;
      if (!auth.support && userId === auth.user.id) continue;
      await this.notifications.sendWithin(tx, userId, [
        {
          ...{ clinicId, kind: 'service.protocol_changed' },
          ...{ category: 'agenda', title: 'Protocolo da clínica mudou' },
          body: auth.support
            ? `O protocolo de ${serviceName} mudou. Confira a sua versão.`
            : `${auth.user.name} ${change}`,
          ...{ link: PROTOCOLS_LINK, screen: 'Protocolos' },
        },
      ]);
    }
  }

  private record(
    { tx, clinicId, auth, client }: Saving,
    action: AuditAction,
    id: string,
    name: string,
    changes: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record(
      tx,
      { clinicIds: [clinicId], platform: false },
      {
        ...{ action, actorId: auth.user.id, client, changes },
        entity: { type: 'Service', id },
        details: { name },
      },
    );
  }
}

/** A versão de quem está sem agenda fica guardada, e a tela não a mostra. */
async function assertHasAgenda(
  { tx, clinicId }: Saving,
  id: string,
): Promise<void> {
  const profile = await tx.professionalProfile.findFirst({
    where: { id, clinicId, isActive: true },
    select: { id: true },
  });
  if (!profile) throw versionMissing();
}

const ONLY_PROCEDURES = 'Só os procedimentos têm protocolo.';

const notFound = () =>
  new DomainException({
    code: ErrorCode.NOT_FOUND,
    message: 'Este serviço não foi encontrado.',
  });

/** A categoria precisa ser desta clínica. O nome vai para a auditoria. */
async function categoryName(
  { tx, clinicId }: Saving,
  id: string,
): Promise<string> {
  const category = await tx.serviceCategory.findFirst({
    where: { id, clinicId },
    select: { name: true },
  });
  if (!category) throw fieldError('categoryId', 'Escolha a categoria.');
  return category.name;
}

/** Os inativos também ocupam o nome. */
async function assertNameFree(
  { tx, clinicId }: Saving,
  name: string,
  ownId?: string,
): Promise<void> {
  const others = (
    await tx.service.findMany({
      where: { clinicId },
      select: { id: true, name: true, isActive: true },
    })
  ).filter(({ id }) => id !== ownId);
  const [wanted, ...keys] = await nameKeys(tx, [
    name,
    ...others.map((other) => other.name),
  ]);
  const taken = others[keys.indexOf(wanted)];
  if (!taken) return;
  throw fieldError(
    'name',
    taken.isActive
      ? 'Já existe um serviço com esse nome.'
      : 'Já existe um serviço inativo com esse nome. Reative-o na lista de serviços.',
    ErrorCode.NAME_TAKEN,
  );
}

/** O antes e o depois. A categoria vai pelo nome, que pode mudar um dia. */
const changesOf = (
  names: readonly ServiceField[],
  from: Partial<ServiceFields>,
  to: ServiceFields,
): Prisma.InputJsonObject =>
  Object.fromEntries(
    names.map((name) => [
      name === 'categoryId' ? 'category' : name,
      { from: from[name] ?? null, to: to[name] },
    ]),
  );
