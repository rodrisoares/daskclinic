import type { Prisma } from '@prisma/client';
import { fieldError } from '../../common/errors/field-error';
import { byName } from '../../common/utils/by-name';
import type { Saving } from '../clinic-settings/clinic-saving';
import type { Tag, TagRef } from './patient-view';

/** As etiquetas da clínica, por nome. */
export async function clinicTags(
  tx: Prisma.TransactionClient,
  clinicId: string,
): Promise<Tag[]> {
  const tags = await tx.patientTag.findMany({
    where: { clinicId },
    select: { id: true, name: true },
  });
  const counts = await tx.patientTagAssignment.groupBy({
    by: ['tagId'],
    where: { clinicId },
    _count: { _all: true },
  });
  const patients = new Map(counts.map((row) => [row.tagId, row._count._all]));
  return tags
    .map(({ id, name }) => ({ id, name, patients: patients.get(id) ?? 0 }))
    .sort(byName(({ name }) => name));
}

/** Troca as etiquetas de um paciente. Devolve os nomes de antes e de depois. */
export async function saveTags(
  { tx, clinicId }: Saving,
  patientId: string,
  current: TagRef[],
  tagIds: string[] | null | undefined,
): Promise<Prisma.InputJsonObject | null> {
  if (tagIds === undefined) return null;
  const wanted = [...new Set(tagIds)];
  const next = await tx.patientTag.findMany({
    where: { clinicId, id: { in: wanted } },
    select: { id: true, name: true },
  });
  if (next.length < wanted.length) {
    throw fieldError('tagIds', 'Uma das etiquetas não existe mais.');
  }
  const added = next.filter(({ id }) => !current.some((tag) => tag.id === id));
  const removed = current.filter(({ id }) => !wanted.includes(id));
  if (added.length + removed.length === 0) return null;
  await tx.patientTagAssignment.deleteMany({
    where: { clinicId, patientId, tagId: { in: removed.map(({ id }) => id) } },
  });
  await tx.patientTagAssignment.createMany({
    data: added.map(({ id }) => ({ clinicId, patientId, tagId: id })),
  });
  return { from: names(current), to: names(next) };
}

const names = (tags: TagRef[]) =>
  tags.map(({ name }) => name).sort(byName((name) => name));
