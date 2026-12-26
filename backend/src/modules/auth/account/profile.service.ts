import { Injectable } from '@nestjs/common';
import { runAsUser } from '../../../common/context/request-context';
import { PrismaService } from '../../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import {
  accountPerson,
  type AuthSession,
  type ClientInfo,
} from '../auth-types';
import type { UpdatePreferencesDto, UpdateProfileDto } from './account.dto';

/** O que a pessoa muda na própria conta, sem confirmar com a senha. */
@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Nome e celular valem em todas as clínicas da pessoa. */
  async update(
    auth: AuthSession,
    { name, phone }: UpdateProfileDto,
    client: ClientInfo,
  ): Promise<void> {
    const { user } = auth;
    const fields = [
      ...(name === undefined || name === user.name ? [] : ['name']),
      ...(phone === undefined || phone === user.phone ? [] : ['phone']),
    ];
    if (fields.length === 0) return;
    await runAsUser(user.id, () =>
      this.prisma.$transaction(async (tx) => {
        await tx.user.updateMany({
          where: { id: user.id },
          data: { name, phone },
        });
        // Só o que mudou: os valores são dados pessoais.
        await this.audit.recordAccount(tx, accountPerson(auth), {
          action: 'account.profile_updated',
          by: 'person',
          details: { fields },
          client,
        });
      }),
    );
  }

  /** O tema e o menu recolhido, iguais em todos os aparelhos. */
  async savePreferences(
    { user }: AuthSession,
    preferences: UpdatePreferencesDto,
  ): Promise<void> {
    const { theme, sidebarCollapsed } = preferences;
    const { teamView, clinicsView, servicesView, patientsView } = preferences;
    await runAsUser(user.id, () =>
      this.prisma.user.updateMany({
        where: { id: user.id },
        data: {
          ...{ theme, sidebarCollapsed },
          ...{ teamView, clinicsView, servicesView, patientsView },
        },
      }),
    );
  }
}
