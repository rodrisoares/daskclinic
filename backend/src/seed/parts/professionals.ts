import type { Prisma } from '@prisma/client';
import type { Period } from '../../modules/clinic-settings/hours-rules';
import { syncAgendaProfile } from '../../modules/professionals/agenda-profile';
import { cutSchedules } from '../../modules/professionals/work-schedule';
import { protocolColumns, storedSteps } from '../../modules/services/protocol';
import { SERVICE_COLORS } from '../../modules/services/services.dto';
import { takesSeat } from '../../modules/team/seats';
import { seedId } from '../seed-id';
import type { SeedPart } from '../seed-part';
import {
  type ClinicKey,
  clinicId,
  EXAMPLE_CLINICS,
  EXAMPLE_PEOPLE,
  userId,
} from './accounts';
import { serviceId } from './services';

interface ExampleProfessional {
  displayName: string;
  specialty: string;
  council: string | null;
  color: string;
  /** De segunda a sexta, e no sábado. */
  weekdays: Period[];
  saturday: Period[];
  /** As chaves dos serviços. */
  services: string[];
  /** O preço próprio, em reais. */
  prices?: Record<string, number>;
  version?: ExampleVersion;
}

/** Uma versão própria, de antes da última mudança da clínica. */
interface ExampleVersion {
  service: string;
  updatedAt: string;
  steps: string[];
  /** Os passos da clínica que eram outros naquele dia, pela posição. */
  clinicBefore: Record<number, string>;
  /** Quantos passos a clínica tinha. */
  clinicCount: number;
}

const MORNING = { opensAt: '08:00', closesAt: '12:00' };
const from13 = (closesAt: string) => ({ opensAt: '13:00', closesAt });

/** Quem atende na Clínica Modelo, como nas telas. */
export const EXAMPLE_PROFESSIONALS: Readonly<
  Record<string, ExampleProfessional>
> = {
  ana: {
    ...{ displayName: 'Dra. Ana Lima', specialty: 'Harmonização facial' },
    ...{ council: 'CRBM 12345/SP', color: '#D6457A' },
    ...{ weekdays: [MORNING, from13('18:00')], saturday: [] },
    services: [
      ...['avaliacao-facial', 'bioestimulador', 'peeling-quimico'],
      ...['preenchimento-labial', 'retorno', 'toxina-botulinica'],
      'tratamento-de-acne',
    ],
    prices: { 'peeling-quimico': 320 },
  },
  carla: {
    ...{ displayName: 'Carla Souza', specialty: 'Estética corporal' },
    ...{ council: null, color: '#1976D2' },
    ...{ weekdays: [MORNING, from13('17:00')], saturday: [MORNING] },
    services: [
      ...['avaliacao-corporal', 'criolipolise', 'drenagem-linfatica'],
      ...['limpeza-de-pele', 'massagem-modeladora', 'radiofrequencia'],
      'retorno',
    ],
    version: {
      ...{ service: 'limpeza-de-pele', updatedAt: '2026-10-14T13:00:00Z' },
      steps: [
        'Conferir a ficha de saúde e as alergias.',
        'Higienizar e passar o vapor de ozônio por 8 minutos.',
        'Aplicar o emoliente e cobrir com filme por 15 minutos.',
        'Extrair os comedões com luvas e gaze, sem forçar lesões inflamadas.',
        'Passar a alta frequência por 3 minutos.',
        'Aplicar a máscara calmante por 15 minutos.',
        'Finalizar com hidratante e protetor solar.',
      ],
      clinicBefore: {
        3: 'Aplicar o emoliente e cobrir com filme por 15 minutos.',
      },
      clinicCount: 6,
    },
  },
  beatriz: {
    ...{ displayName: 'Beatriz Melo', specialty: 'Biomédica esteta' },
    ...{ council: null, color: '#2E9E5B' },
    weekdays: [MORNING, from13('16:00')],
    saturday: [{ opensAt: '08:00', closesAt: '13:00' }],
    services: [
      ...['avaliacao-facial', 'peeling-quimico', 'limpeza-de-pele'],
      ...['microagulhamento', 'depilacao-axilas', 'toxina-botulinica'],
      ...['preenchimento-labial', 'bioestimulador', 'skinbooster', 'retorno'],
    ],
    version: {
      ...{ service: 'preenchimento-labial', updatedAt: '2026-11-25T13:00:00Z' },
      steps: [
        'Conferir a anamnese, os alertas de saúde e o termo de consentimento.',
        'Fotografar os lábios de frente, de perfil e a 45°.',
        'Remover o batom, higienizar com clorexidina e desenhar o contorno com a paciente.',
        'Aplicar o anestésico tópico e aproveitar a espera para preparar a bandeja.',
        'Higienizar de novo e conferir o lote do ácido hialurônico.',
        'Aplicar com cânula, do contorno para o corpo do lábio.',
        'Modelar com leve pressão e conferir a simetria com a paciente no espelho.',
        'Entregar as orientações pós-procedimento e marcar o retorno em 15 dias.',
      ],
      clinicBefore: {
        5: 'Higienizar de novo e conferir o lote do ácido hialurônico.',
      },
      clinicCount: 8,
    },
  },
};

/**
 * Os perfis de quem atende nas clínicas de exemplo: os da Clínica Modelo como
 * nas telas, e os outros como nascem. Quem a pessoa cadastrou fica como está, só
 * com a grade dentro do horário restaurado.
 */
export const professionals: SeedPart = {
  name: 'profissionais',
  async run({ tx }) {
    let saved = 0;
    for (const key of EXAMPLE_CLINICS) {
      const id = clinicId(key);
      const members = await tx.clinicMember.findMany({
        where: { clinicId: id },
        orderBy: { joinedAt: 'asc' },
        select: { id: true },
      });
      for (const member of members) await syncAgendaProfile(tx, id, member);
      const people = EXAMPLE_PEOPLE.filter(({ members: places = [] }) =>
        places.some(
          ({ clinic, role, alsoAttends = false, deactivatedDaysAgo }) =>
            clinic === key &&
            deactivatedDaysAgo === undefined &&
            takesSeat({ role, alsoAttends }),
        ),
      );
      for (const [i, person] of people.entries()) {
        await restore(tx, key, person, SERVICE_COLORS[i]);
        saved += 1;
      }
      await cutSchedules(tx, id, [1, 2, 3, 4, 5, 6, 7]);
    }
    return saved;
  },
};

/** O perfil volta ao original, com a grade, os serviços e a versão. */
async function restore(
  tx: Prisma.TransactionClient,
  clinic: ClinicKey,
  { key, name }: { key: string; name: string },
  color: string,
): Promise<void> {
  const id = clinicId(clinic);
  const example = clinic === 'modelo' ? EXAMPLE_PROFESSIONALS[key] : undefined;
  const { id: professionalId } = await tx.professionalProfile.update({
    where: {
      clinicId_memberId: {
        clinicId: id,
        memberId: seedId(`member:${clinic}:${key}`),
      },
    },
    data: {
      displayName: example?.displayName ?? name,
      specialty: example?.specialty ?? null,
      council: example?.council ?? null,
      color: example?.color ?? color,
      photoFileId: null,
      showOnline: example !== undefined,
    },
    select: { id: true },
  });
  const mine = { clinicId: id, professionalId };
  await tx.workSchedule.deleteMany({ where: mine });
  await tx.professionalService.deleteMany({ where: mine });
  if (!example) return;
  await tx.workSchedule.createMany({
    data: [1, 2, 3, 4, 5, 6].flatMap((weekday) =>
      (weekday === 6 ? example.saturday : example.weekdays).map((period) => ({
        ...{ ...mine, weekday, ...period },
      })),
    ),
  });
  await tx.professionalService.createMany({
    data: example.services.map((service) => ({
      ...{ ...mine, serviceId: serviceId(service) },
      priceCents: example.prices?.[service]
        ? example.prices[service] * 100
        : null,
    })),
  });
  if (example.version) {
    await saveVersion(tx, { ...mine, key }, example.version);
  }
}

async function saveVersion(
  tx: Prisma.TransactionClient,
  { key, ...mine }: { key: string; clinicId: string; professionalId: string },
  { service, updatedAt, steps, clinicBefore, clinicCount }: ExampleVersion,
): Promise<void> {
  const { protocolSteps } = await tx.service.findUniqueOrThrow({
    where: { id: serviceId(service) },
    select: { protocolSteps: true },
  });
  const clinicSteps = storedSteps(protocolSteps);
  // A versão partiu de uma cópia: os passos que já existiam têm o mesmo id.
  const own = steps.map((text, i) => ({
    id:
      i < clinicCount
        ? clinicSteps[i].id
        : seedId(`version:modelo:${key}:step:${i + 1}`),
    text,
  }));
  await tx.professionalService.updateMany({
    where: { ...mine, serviceId: serviceId(service) },
    data: {
      ...protocolColumns(own, userId(key), new Date(updatedAt)),
      protocolSeenSteps: clinicSteps
        .slice(0, clinicCount)
        .map(({ id, text }, i) => ({ id, text: clinicBefore[i + 1] ?? text })),
    },
  });
}
