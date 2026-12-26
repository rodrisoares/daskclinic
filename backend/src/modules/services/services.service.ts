import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { runAsClinic } from '../../common/context/request-context';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { fieldError } from '../../common/errors/field-error';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuditAction } from '../audit/audit-actions';
import { AuditService } from '../audit/audit.service';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { lockClinic } from '../clinic-settings/lock-clinic';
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

type Tx = Prisma.TransactionClient;

/** Uma gravação no catálogo: a transação, a clínica e quem pediu. */
interface Saving {
  tx: Tx;
  clinicId: string;
  auth: AuthSession;
  client: ClientInfo;
}

/** O catálogo de serviços da clínica. */
@Injectable()
export class ServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(auth: AuthSession): Promise<ServicesView> {
    const clinicId = activeMembership(auth).clinic.id;
    return runAsClinic(clinicId, async () => {
      const categories = await this.prisma.serviceCategory.findMany({
        where: { clinicId },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true },
      });
      const services = await this.prisma.service.findMany({
        where: { clinicId },
        select: LIST_ITEM,
      });
      return {
        categories: categories.map(({ id, name }) => ({ id, name })),
        services: services
          .map(listItem)
          .sort((a, b) =>
            a.name.localeCompare(b.name, 'pt-BR', { numeric: true }),
          ),
      };
    });
  }

  async view(auth: AuthSession, id: string): Promise<ServiceView> {
    const clinicId = activeMembership(auth).clinic.id;
    const service = await runAsClinic(clinicId, () =>
      this.prisma.service.findFirst({
        where: { id, clinicId },
        select: WHOLE_SERVICE,
      }),
    );
    if (!service) throw notFound();
    return wholeService(service);
  }

  async create(
    auth: AuthSession,
    { protocolSteps, ...body }: CreateServiceDto,
    client: ClientInfo,
  ): Promise<ServiceView> {
    const next = nextFields(body);
    const steps = mergeSteps([], protocolSteps ?? []);
    if (steps.length > 0 && next.kind !== 'PROCEDURE') {
      throw fieldError('protocolSteps', ONLY_PROCEDURES);
    }
    const id = await this.save(auth, client, async (saving) => {
      const { tx, clinicId } = saving;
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
      await this.record(saving, 'service.created', created.id, next.name, {
        ...changesOf(filledFields(next), {}, { ...next, categoryId: category }),
        ...(steps.length > 0 && {
          protocolSteps: { from: null, to: stepTexts(steps) },
        }),
      });
      return created.id;
    });
    return this.view(auth, id);
  }

  async update(
    auth: AuthSession,
    id: string,
    body: UpdateServiceDto,
    client: ClientInfo,
  ): Promise<ServiceView> {
    await this.save(auth, client, async (saving) => {
      const { tx, clinicId } = saving;
      const current = await tx.service.findFirst({
        where: { id, clinicId },
        select: SERVICE_FIELDS,
      });
      if (!current) throw notFound();
      const next = nextFields(body, current);
      const changed = changedFields(current, next);
      if (changed.length === 0) return;
      const [from, to] = [{ ...current }, { ...next }];
      if (changed.includes('categoryId')) {
        to.categoryId = await categoryName(saving, next.categoryId);
        from.categoryId = await categoryName(saving, current.categoryId);
      }
      if (changed.includes('name')) {
        await assertNameFree(saving, next.name, id);
      }
      const turned = changed.includes('isActive');
      await tx.service.updateMany({
        where: { id, clinicId },
        data: {
          ...only(next, changed),
          ...(turned && { deactivatedAt: next.isActive ? null : new Date() }),
        },
      });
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
      if (rest.length > 0) {
        const changes = changesOf(rest, from, to);
        await this.record(saving, 'service.changed', id, next.name, changes);
      }
    });
    return this.view(auth, id);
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
    });
    return this.view(auth, id);
  }

  /** Uma gravação por vez na clínica, com a auditoria na mesma transação. */
  private save<T>(
    auth: AuthSession,
    client: ClientInfo,
    run: (saving: Saving) => Promise<T>,
  ): Promise<T> {
    const clinicId = activeMembership(auth).clinic.id;
    return runAsClinic(clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        await lockClinic(tx, clinicId);
        return run({ tx, clinicId, auth, client });
      }),
    );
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

const ONLY_PROCEDURES = 'Só os procedimentos têm protocolo.';

const notFound = () =>
  new DomainException({
    code: ErrorCode.NOT_FOUND,
    message: 'Este serviço não foi encontrado.',
  });

/** Quem escreveu de verdade, também no acesso de suporte. */
const authorOf = ({ support, user }: AuthSession) =>
  support?.staff.id ?? user.id;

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
