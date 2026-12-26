import type { GuardianRelationship, Prisma } from '@prisma/client';
import { fieldError, fieldErrors } from '../../common/errors/field-error';
import type { Saving } from '../clinic-settings/clinic-saving';
import { adultBornUntil, dateOf } from './patient-dates';
import type { PatientFields } from './patient-fields';
import { FOR_MINORS, type GuardianDto } from './patients.dto';

export interface Guardian {
  name: string;
  cpf: string;
  phone: string;
  relationship: GuardianRelationship;
  guardianPatientId: string | null;
}
export type StoredGuardian = Guardian & { id: string };

export const GUARDIAN = {
  ...{ id: true, name: true, cpf: true, phone: true, relationship: true },
  guardianPatientId: true,
} as const;

interface Ward {
  /** Vazio num cadastro novo. */
  id: string | null;
  cpf: string | null;
  isMinor: boolean;
  birthDateChanged: boolean;
  /** O que ainda não foi encerrado. */
  current: StoredGuardian | null;
  today: string;
}

/**
 * O responsável como fica depois da gravação. O menor novo precisa de um, e o
 * que já tem não fica sem. Um cadastro antigo pode seguir incompleto.
 */
export async function nextGuardian(
  saving: Saving,
  ward: Ward,
  wanted: GuardianDto | null | undefined,
): Promise<Guardian | null> {
  const { current } = ward;
  // Quem faz 18 anos sem ninguém mexer na data guarda o responsável como está.
  if (!ward.isMinor) return ward.birthDateChanged ? null : current;
  if (!wanted) {
    if (ward.id === null || (current && wanted === null)) {
      throw fieldErrors({
        ...{ 'guardian.name': FOR_MINORS, 'guardian.cpf': FOR_MINORS },
        'guardian.phone': FOR_MINORS,
        'guardian.relationship': 'Obrigatório.',
      });
    }
    if (current) assertOtherPerson(current, ward, 'cpf');
    return current;
  }
  const { patientId, ...typed } = wanted;
  const next = {
    ...{ name: typed.name, cpf: typed.cpf, phone: typed.phone },
    relationship: typed.relationship,
    guardianPatientId: patientId ?? null,
  };
  if (patientId) {
    const known = await guardianPatient(saving, ward, patientId);
    next.name = known.name;
    next.cpf = known.cpf ?? next.cpf;
    next.phone = known.phone ?? next.phone;
  }
  assertOtherPerson(next, ward, 'guardian.cpf');
  return next;
}

function assertOtherPerson(
  guardian: Guardian,
  { cpf }: Ward,
  field: string,
): void {
  if (guardian.cpf !== cpf) return;
  throw fieldError(field, 'O CPF do responsável precisa ser outro.');
}

/** Um paciente da clínica, ativo e maior de idade. Quem já era continua. */
async function guardianPatient(
  { tx, clinicId }: Saving,
  { id, current, today }: Ward,
  patientId: string,
) {
  const isNew = patientId !== current?.guardianPatientId;
  const found =
    patientId !== id &&
    (await tx.patient.findFirst({
      where: {
        ...{ id: patientId, clinicId },
        ...(isNew && {
          isActive: true,
          birthDate: { lte: dateOf(adultBornUntil(today)) as Date },
        }),
      },
      select: { name: true, cpf: true, phone: true },
    }));
  if (found) return found;
  throw fieldError(
    'guardian.patientId',
    'Escolha alguém com 18 anos ou mais e com o cadastro ativo.',
  );
}

const audited = (guardian: Guardian | null) =>
  guardian && {
    ...{ name: guardian.name, cpf: guardian.cpf, phone: guardian.phone },
    relationship: guardian.relationship,
    patientId: guardian.guardianPatientId,
  };

/**
 * Grava o responsável. Outro CPF é outra pessoa: a linha antiga é encerrada e
 * fica no histórico. Devolve o antes e o depois, ou nada, se não mudou.
 */
export async function saveGuardian(
  { tx, clinicId }: Saving,
  patientId: string,
  current: StoredGuardian | null,
  next: Guardian | null,
): Promise<Prisma.InputJsonObject | null> {
  const [from, to] = [audited(current), audited(next)];
  if (JSON.stringify(from) === JSON.stringify(to)) return null;
  const samePerson = current?.cpf === next?.cpf;
  if (current) {
    await tx.patientGuardian.updateMany({
      where: { id: current.id, clinicId },
      data: samePerson && next ? columns(next) : { endedAt: new Date() },
    });
  }
  if (next && !samePerson) {
    await tx.patientGuardian.create({
      data: { clinicId, patientId, ...columns(next) },
      select: { id: true },
    });
  }
  return { from, to };
}

const columns = (guardian: Guardian): Guardian => ({
  ...{ name: guardian.name, cpf: guardian.cpf, phone: guardian.phone },
  relationship: guardian.relationship,
  guardianPatientId: guardian.guardianPatientId,
});

/**
 * Quem é responsável por alguém mudou o nome, o celular ou o CPF: a linha de
 * cada menor acompanha. O que ficou vazio no cadastro não apaga o de lá.
 */
export async function followGuardian(
  saving: Saving,
  guardianPatientId: string,
  { name, cpf, phone }: PatientFields,
): Promise<{ patientId: string; guardian: Prisma.InputJsonObject }[]> {
  const { tx, clinicId } = saving;
  const rows = await tx.patientGuardian.findMany({
    where: { clinicId, guardianPatientId, endedAt: null },
    select: { ...GUARDIAN, patientId: true },
  });
  const followed: { patientId: string; guardian: Prisma.InputJsonObject }[] =
    [];
  for (const { patientId, ...current } of rows) {
    const next = {
      ...{ ...current, name },
      ...{ cpf: cpf ?? current.cpf, phone: phone ?? current.phone },
    };
    const [from, to] = [audited(current), audited(next)];
    if (JSON.stringify(from) === JSON.stringify(to)) continue;
    await tx.patientGuardian.updateMany({
      where: { id: current.id, clinicId },
      data: columns(next),
    });
    followed.push({ patientId, guardian: { from, to } });
  }
  return followed;
}
