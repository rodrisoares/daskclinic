import type { Prisma } from '@prisma/client';
import { fieldError } from '../../common/errors/field-error';
import { byName } from '../../common/utils/by-name';
import type { AuthSession } from '../auth/auth-types';
import type { Saving } from '../clinic-settings/clinic-saving';
import {
  OWN_PROTOCOL,
  type OwnProtocol,
  ownProtocol,
} from '../professionals/own-protocol';
import {
  type ProfessionalPhoto,
  professionalPhoto,
} from '../professionals/professionals-view';
import { teamChanged } from '../team/team-access';
import type { ProtocolStep } from './protocol';
import { fitsWait, type Wait, WAIT_MESSAGE } from './service-fields';
import type { PerformerDto } from './services.dto';

type Tx = Prisma.TransactionClient;

/** Quem tem agenda agora, para as telas de serviços. */
export interface AgendaPerson {
  id: string;
  displayName: string;
  /** O da conta. */
  name: string;
  color: string;
  photo: ProfessionalPhoto;
}

/** Quem realiza um serviço. Os valores vazios são os do serviço. */
export interface Performer {
  professionalId: string;
  priceCents: number | null;
  durationMinutes: number | null;
}

export interface ServicePerson extends AgendaPerson {
  /** É quem está pedindo. */
  isMe: boolean;
  performs: boolean;
  /** Os próprios. Os de quem está desmarcado ficam guardados. */
  priceCents: number | null;
  durationMinutes: number | null;
  /** Só de quem o realiza. */
  version: OwnProtocol | null;
}

export async function agendaPeople(
  tx: Tx,
  clinicId: string,
): Promise<AgendaPerson[]> {
  const rows = await tx.professionalProfile.findMany({
    where: { clinicId, isActive: true },
    select: {
      ...{ id: true, displayName: true, color: true, photoFileId: true },
      member: { select: { user: { select: { name: true } } } },
    },
  });
  return rows
    .map(({ id, displayName, color, photoFileId, member }) => ({
      ...{ id, displayName, name: member.user.name, color },
      photo: professionalPhoto(photoFileId),
    }))
    .sort(byName(({ displayName }) => displayName));
}

/** Quem realiza cada serviço, na ordem das pessoas. */
export async function performersByService(
  tx: Tx,
  clinicId: string,
  people: readonly AgendaPerson[],
): Promise<(serviceId: string) => Performer[]> {
  const links = await tx.professionalService.findMany({
    where: { clinicId, isActive: true },
    select: {
      ...{ professionalId: true, serviceId: true },
      ...{ priceCents: true, durationMinutes: true },
    },
  });
  const places = new Map(people.map(({ id }, i) => [id, i]));
  const place = ({ professionalId }: Performer) =>
    places.get(professionalId) ?? -1;
  const byService = new Map<string, Performer[]>();
  for (const { serviceId, ...link } of links) {
    if (!places.has(link.professionalId)) continue;
    const performers = byService.get(serviceId) ?? [];
    byService.set(serviceId, [
      ...performers,
      {
        professionalId: link.professionalId,
        priceCents: link.priceCents,
        durationMinutes: link.durationMinutes,
      },
    ]);
  }
  return (serviceId) =>
    (byService.get(serviceId) ?? []).sort((a, b) => place(a) - place(b));
}

/** Todos com agenda, com a versão do protocolo de quem tem uma. */
export async function servicePeople(
  tx: Tx,
  { clinicId, serviceId }: { clinicId: string; serviceId: string },
  /** Vazio numa consulta, ou sem protocolo da clínica. */
  clinicSteps: readonly ProtocolStep[],
  auth: AuthSession,
): Promise<ServicePerson[]> {
  const people = await agendaPeople(tx, clinicId);
  const me = await tx.professionalProfile.findFirst({
    where: { clinicId, member: { userId: auth.user.id } },
    select: { id: true },
  });
  const links = await tx.professionalService.findMany({
    where: { clinicId, serviceId },
    select: {
      ...{ professionalId: true, isActive: true },
      ...{ priceCents: true, durationMinutes: true },
      ...OWN_PROTOCOL,
    },
  });
  return people.map((person) => {
    const link = links.find((row) => row.professionalId === person.id);
    const performs = link?.isActive ?? false;
    return {
      ...{ ...person, isMe: person.id === me?.id, performs },
      priceCents: link?.priceCents ?? null,
      durationMinutes: link?.durationMinutes ?? null,
      version: performs ? ownProtocol(link, clinicSteps, auth) : null,
    };
  });
}

/**
 * Grava quem realiza o serviço e devolve o antes e o depois. Desmarcar guarda
 * os valores e a versão do protocolo, e marcar de novo os devolve. A duração
 * guardada em que a espera nova não cabe volta à do serviço.
 */
export async function savePerformers(
  { tx, clinicId }: Saving,
  service: Wait & { id: string; isWaitNew: boolean },
  wanted: readonly PerformerDto[],
): Promise<Prisma.InputJsonObject[]> {
  if (wanted.length === 0 && !service.isWaitNew) return [];
  const people = await agendaPeople(tx, clinicId);
  // Se alguém vier duas vezes, vale a última.
  const asked = new Map(wanted.map((item) => [item.id, item]));
  if ([...asked.keys()].some((id) => !people.some((one) => one.id === id))) {
    throw teamChanged();
  }
  const links = await tx.professionalService.findMany({
    where: { clinicId, serviceId: service.id },
    select: {
      ...{ professionalId: true, isActive: true },
      ...{ priceCents: true, durationMinutes: true },
      professional: { select: { displayName: true } },
    },
  });
  const changed: Prisma.InputJsonObject[] = [];
  // Quem está sem agenda também tem valores guardados.
  const away = links
    .filter((row) => !people.some(({ id }) => id === row.professionalId))
    .map(({ professionalId: id, professional }) => ({ id, ...professional }));
  for (const { id: professionalId, displayName: name } of [
    ...people,
    ...away,
  ]) {
    const isAway = away.some(({ id }) => id === professionalId);
    const link = links.find((row) => row.professionalId === professionalId);
    const ask = asked.get(professionalId);
    const from = {
      performs: link?.isActive ?? false,
      priceCents: link?.priceCents ?? null,
      durationMinutes: link?.durationMinutes ?? null,
    };
    const to = { ...from, performs: ask?.performs ?? from.performs };
    if (ask?.performs) {
      if (ask.priceCents !== undefined) to.priceCents = ask.priceCents;
      if (ask.durationMinutes !== undefined) {
        to.durationMinutes = ask.durationMinutes;
      }
    }
    const fits = fitsWait(service, to.durationMinutes);
    if (service.isWaitNew && (isAway || !to.performs) && !fits) {
      to.durationMinutes = null;
    } else if (!isAway && to.performs && (ask || service.isWaitNew) && !fits) {
      throw fieldError(
        `professionals.${professionalId}.durationMinutes`,
        WAIT_MESSAGE,
      );
    }
    const fields = (['performs', 'priceCents', 'durationMinutes'] as const)
      .filter((field) => from[field] !== to[field])
      .map((field) => [field, { from: from[field], to: to[field] }] as const);
    if (fields.length === 0) continue;
    const key = { clinicId, professionalId, serviceId: service.id };
    const { performs: isActive, ...values } = to;
    if (link) {
      await tx.professionalService.updateMany({
        where: key,
        data: { isActive, ...values },
      });
    } else {
      await tx.professionalService.create({
        data: { ...key, ...values },
        select: { id: true },
      });
    }
    changed.push({ name, ...Object.fromEntries(fields) });
  }
  return changed;
}
