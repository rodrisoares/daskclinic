import { Injectable, Logger } from '@nestjs/common';
import { runAsClinic, runAsSystem } from '../../common/context/request-context';
import { inBackground } from '../../common/utils/in-background';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { ConfirmationService } from '../auth/confirmation.service';
import { TWO_FACTOR_LINK } from '../notifications/notification-types';
import { NotificationsService } from '../notifications/notifications.service';
import { twoFactorRequiredText } from './ownership-texts';
import { activeMembership } from './team-access';
import type { TwoFactorRequirementDto } from './team.dto';

/** Os papéis que precisam do 2FA para entrar na clínica. */
@Injectable()
export class TwoFactorRequirementService {
  private readonly logger = new Logger(TwoFactorRequirementService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly confirmation: ConfirmationService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Pedir o que já vale (dois cliques, outra aba) não muda nada. */
  async set(
    auth: AuthSession,
    { role, required, password }: TwoFactorRequirementDto,
    client: ClientInfo,
  ): Promise<void> {
    const { clinic } = activeMembership(auth);
    const clinicId = clinic.id;
    await this.confirmation.confirmPassword(auth, password, client);
    const changed = await runAsClinic(clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        const { count } = required
          ? await tx.twoFactorRequirement.createMany({
              data: [{ clinicId, role, requiredById: auth.user.id }],
              skipDuplicates: true,
            })
          : await tx.twoFactorRequirement.deleteMany({
              where: { clinicId, role },
            });
        if (count === 0) return false;
        await this.audit.record(
          tx,
          { clinicIds: [clinicId], platform: false },
          {
            action: required
              ? 'team.two_factor_required'
              : 'team.two_factor_optional',
            actorId: auth.user.id,
            entity: { type: 'Clinic', id: clinicId },
            details: { role },
            client,
          },
        );
        return true;
      }),
    );
    if (changed && required) this.tellWhoLacks(clinic, role);
  }

  private tellWhoLacks(
    { id: clinicId, name }: { id: string; name: string },
    role: TwoFactorRequirementDto['role'],
  ): void {
    inBackground(this.logger, 'aviso do 2FA exigido', async () => {
      const members = await runAsSystem(() =>
        this.prisma.clinicMember.findMany({
          where: { clinicId, role, isActive: true },
          select: {
            userId: true,
            user: { select: { twoFactor: { select: { enabledAt: true } } } },
          },
        }),
      );
      for (const { userId, user } of members) {
        if (user.twoFactor?.enabledAt) continue;
        await this.notifications.send(userId, [
          {
            clinicId,
            kind: 'security.two_factor_required',
            category: 'security',
            title: 'Segurança',
            body: twoFactorRequiredText(name),
            link: TWO_FACTOR_LINK,
            screen: 'Meu perfil',
            isFixed: true,
          },
        ]);
      }
    });
  }
}
