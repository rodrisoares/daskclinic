import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { byName } from '../../common/utils/by-name';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import {
  readInClinic,
  type Saving,
  saveInClinic,
} from '../clinic-settings/clinic-saving';
import type { Week } from '../clinic-settings/hours-rules';
import { type ProtocolStep, storedSteps } from '../services/protocol';
import { activeMembership } from '../team/team-access';
import {
  checkVersion,
  findVersion,
  OWN_PROTOCOL,
  type OwnProtocol,
  ownProtocol,
  removeVersion,
  type VersionTarget,
  writeVersion,
} from './own-protocol';
import type { CheckProtocolDto, OwnProtocolDto } from './professionals.dto';
import { doesNotAttend, findProfile } from './professionals.service';
import { loadProfessionals, type Professional } from './professionals-view';
import { clinicWeek } from './work-schedule';

export interface MyProfessionalView {
  professional: Professional;
  clinicWeek: Week;
  holderName: string | null;
  /** Os ativos que a pessoa realiza, por nome. */
  serviceNames: string[];
  /** Só os procedimentos ativos que ela realiza, por nome. */
  protocols: {
    serviceId: string;
    name: string;
    /** `null`: a clínica não escreveu. */
    clinic: {
      steps: ProtocolStep[];
      updatedAt: Date;
      /** `null`: foi pelo acesso de suporte. */
      updatedByName: string | null;
    } | null;
    own: OwnProtocol | null;
  }[];
}

/** O perfil de quem pede, na clínica aberta. */
export const mine = (auth: AuthSession) => ({
  memberId: activeMembership(auth).id,
});

/** O perfil profissional e os protocolos, do lado de quem atende. */
@Injectable()
export class MyProfessionalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  view(auth: AuthSession): Promise<MyProfessionalView> {
    const clinicId = activeMembership(auth).clinic.id;
    return readInClinic(this.prisma, clinicId, async (tx) => {
      const { professionals, services } = await loadProfessionals(
        ...([tx, clinicId, auth] as const),
      );
      const { memberId } = mine(auth);
      const professional = professionals.find(
        (item) => item.memberId === memberId,
      );
      if (!professional) throw doesNotAttend();
      const performed = services.filter(
        ({ id, isActive }) => isActive && professional.serviceIds.includes(id),
      );
      const holder = await tx.clinicMember.findFirst({
        where: { clinicId, isHolder: true },
        select: { user: { select: { name: true } } },
      });
      return {
        professional,
        clinicWeek: await clinicWeek(tx, clinicId),
        holderName: holder?.user.name ?? null,
        serviceNames: performed.map(({ name }) => name),
        protocols: await this.protocols(
          tx,
          auth,
          professional.id,
          performed
            .filter(({ kind }) => kind === 'PROCEDURE')
            .map(({ id }) => id),
        ),
      };
    });
  }

  private async protocols(
    tx: Prisma.TransactionClient,
    auth: AuthSession,
    professionalId: string,
    ids: string[],
  ): Promise<MyProfessionalView['protocols']> {
    const clinicId = activeMembership(auth).clinic.id;
    const services = await tx.service.findMany({
      where: { clinicId, id: { in: ids } },
      select: {
        ...{ id: true, name: true },
        ...{ protocolSteps: true, protocolUpdatedAt: true },
        protocolUpdatedBy: { select: { name: true } },
      },
    });
    const links = await tx.professionalService.findMany({
      where: { clinicId, professionalId, serviceId: { in: ids } },
      select: { serviceId: true, ...OWN_PROTOCOL },
    });
    return services
      .map(({ id, name, ...row }) => {
        const steps = storedSteps(row.protocolSteps);
        const link = links.find(({ serviceId }) => serviceId === id);
        return {
          ...{ serviceId: id, name },
          clinic: row.protocolUpdatedAt && {
            ...{ steps, updatedAt: row.protocolUpdatedAt },
            updatedByName: row.protocolUpdatedBy?.name ?? null,
          },
          own: ownProtocol(link, steps, auth),
        };
      })
      .sort(byName(({ name }) => name));
  }

  /** Cria a versão própria, ou edita a que há. */
  write(
    auth: AuthSession,
    serviceId: string,
    { steps, seenAt }: OwnProtocolDto,
    client: ClientInfo,
  ): Promise<MyProfessionalView> {
    return this.change(auth, { serviceId, seenAt }, client, (saving, target) =>
      writeVersion(this.audit, saving, target, steps),
    );
  }

  check(
    auth: AuthSession,
    serviceId: string,
    { seenAt }: CheckProtocolDto,
    client: ClientInfo,
  ): Promise<MyProfessionalView> {
    return this.change(auth, { serviceId, seenAt }, client, checkVersion);
  }

  remove(
    auth: AuthSession,
    serviceId: string,
    client: ClientInfo,
  ): Promise<MyProfessionalView> {
    return this.change(auth, { serviceId }, client, (saving, target) =>
      removeVersion(this.audit, saving, target),
    );
  }

  private async change(
    auth: AuthSession,
    { serviceId, seenAt }: { serviceId: string; seenAt?: string },
    client: ClientInfo,
    run: (saving: Saving, target: VersionTarget) => Promise<void>,
  ): Promise<MyProfessionalView> {
    await saveInClinic(this.prisma, auth, client, async (saving) => {
      const { id: professionalId } = await findProfile(saving, mine(auth));
      const ids = { professionalId, serviceId };
      await run(
        saving,
        await findVersion(saving, ids, { evenInactive: false, seenAt }),
      );
    });
    return this.view(auth);
  }
}
