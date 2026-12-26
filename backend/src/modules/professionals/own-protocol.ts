import { Prisma } from '@prisma/client';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { AuditService } from '../audit/audit.service';
import type { AuthSession } from '../auth/auth-types';
import { authorOf, type Saving } from '../clinic-settings/clinic-saving';
import {
  mergeSteps,
  protocolColumns,
  type ProtocolStep,
  stepTexts,
  storedSteps,
} from '../services/protocol';
import type { StepDto } from '../services/services.dto';

/** A versão de uma pessoa do protocolo da clínica. */
export interface OwnProtocol {
  steps: ProtocolStep[];
  updatedAt: Date;
  /** `null`: foi pelo acesso de suporte. */
  updatedByName: string | null;
  updatedByMe: boolean;
  /** A clínica mudou os passos depois da última conferência. */
  isOutdated: boolean;
  /** O protocolo da clínica como era nessa última conferência. */
  seenSteps: ProtocolStep[];
}

export const OWN_PROTOCOL = {
  ...{ protocolSteps: true, protocolSeenSteps: true },
  ...{ protocolUpdatedAt: true, protocolUpdatedById: true },
  protocolUpdatedBy: { select: { name: true } },
} as const;

type Row = Prisma.ProfessionalServiceGetPayload<{
  select: typeof OWN_PROTOCOL;
}>;

const isSame = (a: readonly ProtocolStep[], b: readonly ProtocolStep[]) =>
  JSON.stringify(stepTexts(a)) === JSON.stringify(stepTexts(b));

/** `null` sem versão própria, ou sem protocolo da clínica para ela partir. */
export function ownProtocol(
  row: Row | undefined,
  clinicSteps: readonly ProtocolStep[],
  auth: AuthSession,
): OwnProtocol | null {
  if (!row?.protocolUpdatedAt || clinicSteps.length === 0) return null;
  const seenSteps = storedSteps(row.protocolSeenSteps);
  return {
    steps: storedSteps(row.protocolSteps),
    updatedAt: row.protocolUpdatedAt,
    updatedByName: row.protocolUpdatedBy?.name ?? null,
    updatedByMe: row.protocolUpdatedById === auth.user.id,
    isOutdated: !isSame(seenSteps, clinicSteps),
    seenSteps,
  };
}

/** A versão em que se está mexendo, já com o que a conferência precisa. */
export interface VersionTarget {
  linkId: string;
  professional: { id: string; displayName: string };
  serviceName: string;
  clinicSteps: ProtocolStep[];
  /** O protocolo da clínica mudou depois que a tela de quem salva abriu. */
  isClinicNewer: boolean;
  /** Vazio: ainda usa o da clínica. */
  ownSteps: ProtocolStep[];
  seenSteps: ProtocolStep[];
}

const VERSION = {
  ...{ id: true, protocolSteps: true, protocolSeenSteps: true },
  professional: { select: { id: true, displayName: true } },
  service: {
    select: {
      ...{ name: true, kind: true, isActive: true },
      ...{ protocolSteps: true, protocolUpdatedAt: true },
    },
  },
} as const;

/** Só de um procedimento que a pessoa realiza e que a clínica já escreveu. */
export async function findVersion(
  { tx, clinicId }: Saving,
  ids: { professionalId: string; serviceId: string },
  options: {
    evenInactive: boolean;
    /** A data do protocolo da clínica que a tela mostrava. */
    seenAt?: string;
  },
): Promise<VersionTarget> {
  const link = await tx.professionalService.findFirst({
    where: { ...ids, clinicId, isActive: true },
    select: VERSION,
  });
  const service = link?.service;
  if (
    service?.kind !== 'PROCEDURE' ||
    !(service.isActive || options.evenInactive) ||
    !link
  ) {
    throw new DomainException({
      code: ErrorCode.NOT_FOUND,
      message: 'Este protocolo não foi encontrado.',
    });
  }
  const clinicSteps = storedSteps(service.protocolSteps);
  if (clinicSteps.length === 0) {
    throw new DomainException({
      code: ErrorCode.CONFLICT,
      message: 'A clínica ainda não escreveu o protocolo.',
    });
  }
  return {
    ...{ linkId: link.id, professional: link.professional, clinicSteps },
    serviceName: service.name,
    isClinicNewer:
      options.seenAt !== undefined &&
      Date.parse(options.seenAt) !== service.protocolUpdatedAt?.getTime(),
    ownSteps: storedSteps(link.protocolSteps),
    seenSteps: storedSteps(link.protocolSeenSteps),
  };
}

export const versionMissing = () =>
  new DomainException({
    code: ErrorCode.NOT_FOUND,
    message: 'Esta versão do protocolo não foi encontrada.',
  });

/**
 * Escrever ou editar conta como conferir. Se a clínica mudou nesse meio-tempo,
 * o texto é salvo e a versão continua por conferir.
 */
export async function writeVersion(
  audit: AuditService,
  saving: Saving,
  target: VersionTarget,
  wanted: readonly StepDto[],
): Promise<void> {
  const { clinicSteps, ownSteps, isClinicNewer } = target;
  // A versão parte de uma cópia: o passo que veio da clínica mantém o id dela.
  const steps = mergeSteps([...ownSteps, ...clinicSteps], wanted);
  if (isSame(ownSteps, steps)) {
    return isClinicNewer ? undefined : checkVersion(saving, target);
  }
  await saving.tx.professionalService.updateMany({
    where: { id: target.linkId, clinicId: saving.clinicId },
    data: {
      ...protocolColumns(steps, authorOf(saving.auth)),
      ...(!isClinicNewer && {
        protocolSeenSteps: clinicSteps as unknown as Prisma.InputJsonArray,
      }),
    },
  });
  await record(audit, saving, target, steps);
}

/** A versão fica como está, conferida com o protocolo que a pessoa viu. */
export async function checkVersion(
  { tx, clinicId }: Saving,
  { linkId, clinicSteps, isClinicNewer, ownSteps, seenSteps }: VersionTarget,
): Promise<void> {
  if (ownSteps.length === 0) throw versionMissing();
  if (isClinicNewer) {
    throw new DomainException({
      code: ErrorCode.CONFLICT,
      message:
        'A clínica mudou o protocolo de novo enquanto você conferia. Veja o que mudou agora.',
    });
  }
  if (isSame(seenSteps, clinicSteps)) return;
  await tx.professionalService.updateMany({
    where: { id: linkId, clinicId },
    data: {
      protocolSeenSteps: clinicSteps as unknown as Prisma.InputJsonArray,
    },
  });
}

/** Volta a usar o da clínica. Sem versão própria, não faz nada. */
export async function removeVersion(
  audit: AuditService,
  saving: Saving,
  target: VersionTarget,
): Promise<void> {
  if (target.ownSteps.length === 0) return;
  await saving.tx.professionalService.updateMany({
    where: { id: target.linkId, clinicId: saving.clinicId },
    data: {
      ...protocolColumns([], authorOf(saving.auth)),
      protocolSeenSteps: Prisma.DbNull,
    },
  });
  await record(audit, saving, target, []);
}

const textsOrNull = (steps: readonly ProtocolStep[]) =>
  steps.length > 0 ? stepTexts(steps) : null;

function record(
  audit: AuditService,
  { tx, clinicId, auth, client }: Saving,
  { professional, serviceName, ownSteps }: VersionTarget,
  steps: readonly ProtocolStep[],
): Promise<void> {
  const kept =
    ownSteps.length > 0
      ? 'professional.protocol_changed'
      : 'professional.protocol_written';
  return audit.record(
    tx,
    { clinicIds: [clinicId], platform: false },
    {
      action: steps.length > 0 ? kept : 'professional.protocol_removed',
      ...{ actorId: auth.user.id, client },
      entity: { type: 'ProfessionalProfile', id: professional.id },
      details: { name: professional.displayName, service: serviceName },
      changes: {
        protocolSteps: { from: textsOrNull(ownSteps), to: textsOrNull(steps) },
      },
    },
  );
}
