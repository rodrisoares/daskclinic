import type { Prisma } from '@prisma/client';
import { DEFAULT_TIME_ZONE, localDate } from '../../common/utils/zoned-time';
import { INITIAL_HOURS } from '../../modules/clinic-settings/initial-settings';
import { toDate } from '../../modules/clinic-settings/hours-rules';
import { removeAgendaProfiles } from '../remove-agenda-profiles';
import { seedId } from '../seed-id';
import type { SeedPart } from '../seed-part';
import { type ClinicKey, clinicId, EXAMPLE_CLINICS } from './accounts';
import { NEW_CLINIC_ID } from './new-clinic';

/** Uma clínica que ainda não preencheu nada em Configurações. */
const EMPTY = {
  ...{ documentType: null, document: null, brandColor: '#1976D2' },
  ...{ phone: null, postalCode: null, street: null, number: null },
  ...{ complement: null, district: null, city: null, state: null },
  ...{ logoFileId: null, storageUsedBytes: 0, instagram: null },
} satisfies Prisma.ClinicUpdateInput & { logoFileId: null };

/** O CNPJ é o das telas: fictício, com os dígitos de propósito errados. */
const MODELO = {
  type: 'FACIAL_AND_BODY',
  documentType: 'CNPJ',
  document: '00000000000100',
  ...{ phone: '11912345678', instagram: 'clinicamodelo' },
  ...{ postalCode: '01015000', street: 'Rua das Palmeiras', number: '450' },
  ...{ complement: 'sala 12', district: 'Centro' },
  ...{ city: 'São Paulo', state: 'SP' },
} as const;

/** As clínicas novas, com o passo a passo inicial por fazer. */
const TO_START: readonly string[] = [clinicId('aurora'), NEW_CLINIC_ID];

const MODELO_HOURS = [1, 2, 3, 4, 5, 6].map((weekday) => ({
  ...{ weekday, opensAt: '08:00' },
  closesAt: weekday === 6 ? '13:00' : '19:00',
}));

const LOCAL_HOLIDAYS = [
  {
    ...{ key: 'sao-paulo', monthDay: '01-25' },
    scope: 'MUNICIPAL',
    name: 'Aniversário de São Paulo',
  },
  {
    ...{ key: 'revolucao', monthDay: '07-09' },
    scope: 'STATE',
    name: 'Revolução Constitucionalista',
  },
] as const;

/** O passo a passo recomeça do zero, sem o que ele criou da outra vez. */
async function restart(tx: Prisma.TransactionClient, clinicId: string) {
  await removeAgendaProfiles(tx, { clinicId });
  await tx.service.deleteMany({ where: { clinicId } });
  await tx.clinicInvite.deleteMany({
    where: { clinicId, status: 'PENDING', becomesHolder: false },
  });
}

/** A próxima vez que o dia acontece, contando hoje. */
export function nextOccurrence(monthDay: string, now: Date): Date {
  const today = localDate(now, DEFAULT_TIME_ZONE);
  const year = Number(today.slice(0, 4));
  const day = `${year}-${monthDay}`;
  return toDate(day >= today ? day : `${year + 1}-${monthDay}`);
}

/**
 * As configurações das clínicas de exemplo: a Clínica Modelo como nas telas, e
 * as outras como nascem. Os feriados e recessos que a pessoa cadastrou ficam.
 */
export const clinicSettings: SeedPart = {
  name: 'configurações das clínicas',
  async run({ tx, now }) {
    const modelo = clinicId('modelo' satisfies ClinicKey);
    const ids = [...EXAMPLE_CLINICS.map(clinicId), NEW_CLINIC_ID];
    for (const id of ids) {
      const isModelo = id === modelo;
      const isToStart = TO_START.includes(id);
      if (isToStart) await restart(tx, id);
      const where = { clinicId: id };
      await tx.clinic.update({
        where: { id },
        data: {
          ...{ ...EMPTY, ...(isModelo && MODELO) },
          ...(isToStart
            ? { onboardingStep: 1, onboardingCompletedAt: null }
            : { onboardingStep: 7, onboardingCompletedAt: now }),
        },
      });
      await tx.professionalProfile.updateMany({
        where,
        data: { photoFileId: null },
      });
      await tx.storedFile.deleteMany({ where });
      // As trocas do nome no link recomeçam.
      await tx.clinicSlugChange.deleteMany({ where });
      const parameters = { arrivalAlertMinutes: 15 };
      await tx.clinicSettings.upsert({
        where,
        create: { ...where, ...parameters },
        update: parameters,
      });
      await tx.businessHours.deleteMany({ where });
      await tx.businessHours.createMany({
        data: (isModelo ? MODELO_HOURS : INITIAL_HOURS).map((hours) => ({
          ...where,
          ...hours,
        })),
      });
      // Todos os feriados nacionais voltam a fechar.
      await tx.clinicClosure.deleteMany({
        where: { ...where, kind: 'NATIONAL_HOLIDAY' },
      });
    }
    for (const { key, monthDay, name, scope } of LOCAL_HOLIDAYS) {
      const id = seedId(`closure:modelo:${key}`);
      const date = nextOccurrence(monthDay, now);
      const data = {
        ...{ clinicId: modelo, name, scope },
        kind: 'LOCAL_HOLIDAY',
        ...{ startDate: date, endDate: date },
      } as const;
      await tx.clinicClosure.upsert({
        where: { id },
        create: { id, ...data },
        update: data,
      });
    }
    return ids.length;
  },
};
