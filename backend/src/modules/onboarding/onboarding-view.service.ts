import { Injectable } from '@nestjs/common';
import type { ClinicRole, ClinicType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { type AuthSession, hidesValues } from '../auth/auth-types';
import { readInClinic } from '../clinic-settings/clinic-saving';
import type { Week } from '../clinic-settings/hours-rules';
import {
  ClinicProfileService,
  type ClinicProfileView,
} from '../clinic-settings/profile.service';
import { freeColor } from '../professionals/agenda-profile';
import { clinicWeek } from '../professionals/work-schedule';
import { monthlyCents, takesSeat } from '../team/seats';
import { activeMembership } from '../team/team-access';
import { type Suggestion, SUGGESTIONS } from './suggestions';

export const LAST_STEP = 7;

export interface OnboardingSeats {
  total: number;
  /** A quantidade antes da primeira mudança. */
  initial: number;
  /** Escolhida no cadastro do site, e não por quem criou a clínica. */
  chosenAtSignup: boolean;
  /** Quem ocupa uma vaga, fora quem pede: a equipe e os convites abertos. */
  others: string[];
  isTrial: boolean;
  /** O plano hoje e cada vaga a mais, por mês. `null`: valores escondidos. */
  monthlyCents: number | null;
  seatMonthlyCents: number | null;
}

export interface OnboardingView {
  /** O primeiro passo que falta, de 1 a 7. */
  step: number;
  isCompleted: boolean;
  clinic: ClinicProfileView;
  week: Week;
  attending: {
    alsoAttends: boolean;
    displayName: string;
    specialty: string | null;
    color: string;
  };
  /** Os que já existem, na ordem em que foram criados. */
  services: {
    id: string;
    name: string;
    durationMinutes: number;
    priceCents: number;
    isActive: boolean;
    /** Aparece no link quando está marcado. */
    showOnline: boolean;
  }[];
  suggestions: Record<ClinicType, Suggestion[]>;
  seats: OnboardingSeats;
  /** Os convites abertos, que já foram enviados. */
  invites: { id: string; name: string; email: string; role: ClinicRole }[];
}

@Injectable()
export class OnboardingViewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly profiles: ClinicProfileService,
  ) {}

  async view(auth: AuthSession): Promise<OnboardingView> {
    const { id: memberId, clinic } = activeMembership(auth);
    const clinicId = clinic.id;
    const profile = await this.profiles.view(auth);
    const rest = await readInClinic(this.prisma, clinicId, async (tx) => {
      const progress = await tx.clinic.findUniqueOrThrow({
        where: { id: clinicId },
        select: {
          ...{ onboardingStep: true, onboardingCompletedAt: true },
          createdById: true,
        },
      });
      const members = await tx.clinicMember.findMany({
        where: { clinicId, isActive: true },
        orderBy: { joinedAt: 'asc' },
        select: {
          ...{ id: true, role: true, alsoAttends: true },
          user: { select: { name: true } },
        },
      });
      const invites = await tx.clinicInvite.findMany({
        where: {
          ...{ clinicId, status: 'PENDING' },
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: 'asc' },
        select: {
          ...{ id: true, name: true, email: true, role: true },
          alsoAttends: true,
        },
      });
      const mine = await tx.professionalProfile.findFirst({
        where: { clinicId, memberId },
        select: { displayName: true, specialty: true, color: true },
      });
      const plan = await tx.subscription.findUniqueOrThrow({
        where: { clinicId },
        select: { seats: true, status: true, cycle: true, priceTable: true },
      });
      const firstChange = await tx.seatChange.findFirst({
        where: { clinicId },
        orderBy: { createdAt: 'asc' },
        select: { fromSeats: true },
      });
      const services = await tx.service.findMany({
        where: { clinicId },
        orderBy: { createdAt: 'asc' },
        select: {
          ...{ id: true, name: true, durationMinutes: true },
          ...{ priceCents: true, isActive: true },
          ...{ showOnline: true, consultationKind: true },
        },
      });
      const others = [
        ...members
          .filter((person) => person.id !== memberId && takesSeat(person))
          .map(({ user }) => user.name),
        ...invites.filter(takesSeat).map(({ name }) => name),
      ];
      const { seats: total, status, cycle, priceTable } = plan;
      // O suporte não grava aqui, mas pode ler.
      const hidden = hidesValues(auth);
      return {
        step: progress.onboardingStep,
        isCompleted: progress.onboardingCompletedAt !== null,
        week: await clinicWeek(tx, clinicId),
        attending: {
          alsoAttends:
            members.find(({ id }) => id === memberId)?.alsoAttends ?? false,
          displayName: mine?.displayName ?? auth.user.name,
          specialty: mine?.specialty ?? null,
          color: mine?.color ?? (await freeColor(tx, clinicId)),
        },
        services: services.map((service) => ({
          ...{ id: service.id, name: service.name },
          durationMinutes: service.durationMinutes,
          ...{ priceCents: service.priceCents, isActive: service.isActive },
          // Marcar de novo o devolve ao link.
          showOnline: service.isActive
            ? service.showOnline
            : service.consultationKind !== 'RETURN',
        })),
        seats: {
          ...{ total, others, initial: firstChange?.fromSeats ?? total },
          chosenAtSignup: !progress.createdById,
          isTrial: status === 'TRIAL',
          monthlyCents: hidden ? null : monthlyCents(priceTable, cycle, total),
          seatMonthlyCents: hidden ? null : priceTable.seatMonthlyCents,
        },
        invites: invites.map(({ id, name, email, role }) => ({
          ...{ id, name, email, role },
        })),
      };
    });
    return { clinic: profile, suggestions: SUGGESTIONS, ...rest };
  }
}
