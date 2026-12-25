import { Injectable } from '@nestjs/common';
import { runAsClinic } from '../../common/context/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { activeMembership } from '../team/team-access';
import type { UpdateParametersDto } from './clinic-settings.dto';
import { lockClinic } from './lock-clinic';

export interface ClinicParametersView {
  /** Quantos minutos antes o aviso de paciente chegando aparece. */
  arrivalAlertMinutes: number;
}

const PARAMETERS = { arrivalAlertMinutes: true } as const;

/** Os parâmetros simples da clínica. */
@Injectable()
export class ParametersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  view(auth: AuthSession): Promise<ClinicParametersView> {
    const clinicId = activeMembership(auth).clinic.id;
    return runAsClinic(clinicId, async () => {
      const { arrivalAlertMinutes } =
        await this.prisma.clinicSettings.findUniqueOrThrow({
          where: { clinicId },
          select: PARAMETERS,
        });
      return { arrivalAlertMinutes };
    });
  }

  async update(
    auth: AuthSession,
    { arrivalAlertMinutes }: UpdateParametersDto,
    client: ClientInfo,
  ): Promise<ClinicParametersView> {
    const clinicId = activeMembership(auth).clinic.id;
    await runAsClinic(clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        await lockClinic(tx, clinicId);
        const current = await tx.clinicSettings.findUniqueOrThrow({
          where: { clinicId },
          select: PARAMETERS,
        });
        const from = current.arrivalAlertMinutes;
        if (from === arrivalAlertMinutes) return;
        await tx.clinicSettings.updateMany({
          where: { clinicId },
          data: { arrivalAlertMinutes },
        });
        await this.audit.record(
          tx,
          { clinicIds: [clinicId], platform: false },
          {
            ...{ action: 'clinic.parameters_changed', actorId: auth.user.id },
            entity: { type: 'Clinic', id: clinicId },
            changes: { arrivalAlertMinutes: { from, to: arrivalAlertMinutes } },
            client,
          },
        );
      }),
    );
    return this.view(auth);
  }
}
