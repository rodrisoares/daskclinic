import { Injectable } from '@nestjs/common';
import type { ClinicType } from '@prisma/client';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { fieldErrors } from '../../common/errors/field-error';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import {
  readInClinic,
  type Saving,
  saveInClinic,
} from '../clinic-settings/clinic-saving';
import type { UpdateClinicProfileDto } from '../clinic-settings/clinic-settings.dto';
import {
  shownPeriods,
  type Week,
  weekOf,
} from '../clinic-settings/hours-rules';
import { HoursService } from '../clinic-settings/hours.service';
import { ClinicProfileService } from '../clinic-settings/profile.service';
import { ProfessionalsService } from '../professionals/professionals.service';
import { clinicWeek } from '../professionals/work-schedule';
import { ServicesService } from '../services/services.service';
import { InvitesService } from '../team/invites.service';
import { activeMembership } from '../team/team-access';
import { TeamService } from '../team/team.service';
import type {
  AttendingDto,
  OnboardingHoursDto,
  OnboardingInvitesDto,
  OnboardingServiceDto,
  OnboardingServicesDto,
} from './onboarding.dto';
import { LAST_STEP } from './onboarding-view.service';
import { detailsOf } from './suggestions';

/**
 * O passo a passo inicial. Cada passo grava pelas mesmas regras das telas de
 * Configurações e de Usuários, e guarda até onde a pessoa chegou.
 */
@Injectable()
export class OnboardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly profiles: ClinicProfileService,
    private readonly hours: HoursService,
    private readonly team: TeamService,
    private readonly invites: InvitesService,
    private readonly professionals: ProfessionalsService,
    private readonly services: ServicesService,
  ) {}

  /** O tipo e os dados da clínica. */
  async setClinic(
    auth: AuthSession,
    body: UpdateClinicProfileDto | { type: ClinicType },
    next: number,
    client: ClientInfo,
  ): Promise<void> {
    await this.assertOpen(auth);
    await this.profiles.update(auth, body, client);
    await this.save(auth, client, (saving) => advance(saving, next));
  }

  /**
   * O horário da clínica. A grade de quem é titular o acompanha enquanto for
   * igual a ele: a que a pessoa já mudou só é cortada, como sempre.
   */
  async setHours(
    auth: AuthSession,
    { week }: OnboardingHoursDto,
    client: ClientInfo,
  ): Promise<void> {
    await this.save(auth, client, async (saving) => {
      const { tx, clinicId } = saving;
      const before = await clinicWeek(tx, clinicId);
      const mine = await myProfile(saving);
      await this.hours.updateWithin(saving, { week });
      if (mine?.isActive && isSameWeek(weekOf(mine.schedules), before)) {
        await this.professionals.updateWithin(
          saving,
          { id: mine.id },
          { week: await clinicWeek(tx, clinicId) },
        );
      }
      await advance(saving, 4);
    });
  }

  /**
   * "Você também atende?". Quem passa a atender por aqui já fica pronto: com a
   * grade igual ao horário da clínica, no link e nos serviços que existem.
   */
  async setAttending(
    auth: AuthSession,
    { alsoAttends, displayName, specialty, color }: AttendingDto,
    client: ClientInfo,
  ): Promise<void> {
    await this.save(auth, client, async (saving, step) => {
      const { tx, clinicId } = saving;
      const isChange = await this.team.setAttendanceWithin(
        ...([tx, auth, alsoAttends, client] as const),
      );
      const mine = alsoAttends && (await myProfile(saving));
      if (mine) {
        const isStart = isChange || step <= 4;
        await this.professionals.updateWithin(
          saving,
          { id: mine.id },
          {
            ...{ displayName, specialty: specialty ?? null, color },
            ...(isStart && {
              showOnline: true,
              addServiceIds: await activeServices(saving),
              ...(mine.schedules.length === 0 && {
                week: await clinicWeek(tx, clinicId),
              }),
            }),
          },
        );
      }
      await advance(saving, 5);
    });
  }

  /**
   * Os marcados ficam ativos, no link e com o preço. O desmarcado que já existe
   * fica inativo, e a sugestão desmarcada não é criada.
   */
  async setServices(
    auth: AuthSession,
    { services }: OnboardingServicesDto,
    client: ClientInfo,
  ): Promise<void> {
    await this.save(auth, client, async (saving) => {
      const { tx, clinicId } = saving;
      const mine = await myProfile(saving);
      const performers = mine?.isActive
        ? [{ id: mine.id, performs: true }]
        : null;
      const categories = await tx.serviceCategory.findMany({
        where: { clinicId },
        select: { id: true, sortOrder: true },
      });
      const current = await tx.service.findMany({
        where: { clinicId },
        select: { id: true, isActive: true, consultationKind: true },
      });
      const problems: Record<string, string> = {};
      for (const [i, row] of services.entries()) {
        try {
          const existing = current.find(({ id }) => id === row.id);
          if (row.id) {
            const isBack = row.isOffered && existing?.isActive === false;
            await this.services.updateWithin(saving, row.id, {
              ...fieldsOf(row),
              isActive: row.isOffered,
              ...(isBack && {
                showOnline: existing.consultationKind !== 'RETURN',
                showPriceOnline: true,
                professionals: performers,
              }),
            });
          } else if (row.isOffered) {
            const { category, color, consultationKind } = detailsOf(
              row.suggestion,
            );
            await this.services.createWithin(saving, {
              ...{ ...fieldsOf(row), color, consultationKind },
              kind: consultationKind ? 'CONSULTATION' : 'PROCEDURE',
              categoryId: categories.find((one) => one.sortOrder === category)
                ?.id,
              ...{ prepMinutes: 0, isActive: true, showPriceOnline: true },
              showOnline: consultationKind !== 'RETURN',
              professionals: performers,
            });
          }
        } catch (err: unknown) {
          Object.assign(problems, rowProblem(i, err));
        }
      }
      if (Object.keys(problems).length > 0) throw fieldErrors(problems);
      await advance(saving, 6);
    });
  }

  async invite(
    auth: AuthSession,
    { people }: OnboardingInvitesDto,
    client: ClientInfo,
  ): Promise<void> {
    await this.assertOpen(auth);
    await this.invites.createMany(auth, people, client);
    await this.skipInvites(auth, client);
  }

  skipInvites(auth: AuthSession, client: ClientInfo): Promise<void> {
    return this.save(auth, client, (saving) => advance(saving, LAST_STEP));
  }

  async complete(auth: AuthSession, client: ClientInfo): Promise<void> {
    await saveInClinic(this.prisma, auth, client, async (saving) => {
      const { step, isCompleted } = await progressOf(saving);
      if (isCompleted) return;
      if (step < LAST_STEP) throw notThereYet();
      await saving.tx.clinic.updateMany({
        where: { id: saving.clinicId },
        data: { onboardingCompletedAt: new Date() },
      });
    });
  }

  private async assertOpen(auth: AuthSession): Promise<void> {
    const clinicId = activeMembership(auth).clinic.id;
    const { isCompleted } = await readInClinic(this.prisma, clinicId, (tx) =>
      progressOf({ tx, clinicId }),
    );
    if (isCompleted) throw alreadyDone();
  }

  private save(
    auth: AuthSession,
    client: ClientInfo,
    run: (saving: Saving, step: number) => Promise<void>,
  ): Promise<void> {
    return saveInClinic(this.prisma, auth, client, async (saving) => {
      const { step, isCompleted } = await progressOf(saving);
      if (isCompleted) throw alreadyDone();
      await run(saving, step);
    });
  }
}

type Place = Pick<Saving, 'tx' | 'clinicId'>;

async function progressOf({ tx, clinicId }: Place) {
  const { onboardingStep, onboardingCompletedAt } =
    await tx.clinic.findUniqueOrThrow({
      where: { id: clinicId },
      select: { onboardingStep: true, onboardingCompletedAt: true },
    });
  return { step: onboardingStep, isCompleted: onboardingCompletedAt !== null };
}

/** Voltar e salvar um passo de antes não faz a pessoa perder o lugar. */
async function advance({ tx, clinicId }: Place, step: number): Promise<void> {
  await tx.clinic.updateMany({
    where: { id: clinicId, onboardingStep: { lt: step } },
    data: { onboardingStep: step },
  });
}

/** O perfil profissional de quem pede, também o guardado. */
const myProfile = ({ tx, clinicId, auth }: Saving) =>
  tx.professionalProfile.findFirst({
    where: { clinicId, memberId: activeMembership(auth).id },
    select: {
      ...{ id: true, isActive: true },
      schedules: { select: { weekday: true, opensAt: true, closesAt: true } },
    },
  });

const activeServices = async ({ tx, clinicId }: Place): Promise<string[]> =>
  (
    await tx.service.findMany({
      where: { clinicId, isActive: true },
      select: { id: true },
    })
  ).map(({ id }) => id);

const isSameWeek = (a: Week, b: Week) =>
  a.every(
    ({ periods }, i) =>
      shownPeriods(periods).join() === shownPeriods(b[i].periods).join(),
  );

const fieldsOf = ({
  name,
  durationMinutes,
  priceCents,
}: OnboardingServiceDto) => ({ name, durationMinutes, priceCents });

/** A recusa de um serviço vai para a linha dele. */
function rowProblem(i: number, err: unknown): Record<string, string> {
  if (!(err instanceof DomainException)) throw err;
  const { fields } = (err.details ?? {}) as { fields?: object };
  const field = Object.keys(fields ?? {}).at(0);
  if (!field) throw err;
  // A lista só tem o nome, a duração e o preço: o resto é da duração.
  const shown = field === 'name' ? field : 'durationMinutes';
  return { [`services.${i}.${shown}`]: err.message };
}

const alreadyDone = () =>
  new DomainException({
    code: ErrorCode.CONFLICT,
    message:
      'O passo a passo já foi concluído. Mude o que precisar em Configurações.',
  });

const notThereYet = () =>
  new DomainException({
    code: ErrorCode.CONFLICT,
    message: 'Ainda faltam passos para concluir.',
  });
