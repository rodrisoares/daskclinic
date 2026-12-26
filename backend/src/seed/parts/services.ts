import type { ConsultationKind, Prisma } from '@prisma/client';
import { INITIAL_CATEGORIES } from '../../modules/services/initial-categories';
import { nameKeys } from '../../modules/services/name-keys';
import { protocolColumns } from '../../modules/services/protocol';
import { seedId } from '../seed-id';
import type { SeedPart } from '../seed-part';
import { clinicId, EXAMPLE_CLINICS, userId } from './accounts';
import { NEW_CLINIC_ID } from './new-clinic';

type CategoryName = (typeof INITIAL_CATEGORIES)[number]['name'];

interface ExampleService {
  key: string;
  name: string;
  category: CategoryName;
  minutes: number;
  reais: number;
  /** Só na consulta. */
  consultation?: ConsultationKind;
  online?: boolean;
  hidePrice?: boolean;
  returnDays?: number;
  sessions?: number;
  prep?: number;
  /** O minuto em que a espera começa e quanto ela dura. */
  wait?: [start: number, minutes: number];
  color?: string;
  inactiveSince?: string;
  pre?: string;
  post?: string;
  protocol?: { updatedAt: string; steps: string[] };
}

const COLORS: Partial<Record<CategoryName, string>> = {
  ...{ Facial: '#D6457A', Corporal: '#1976D2', Injetáveis: '#7C5CC4' },
};
const OTHER_COLOR = '#475467';

const FILLER_PROTOCOL = [
  'Conferir a anamnese, os alertas de saúde e o termo de consentimento.',
  'Fotografar os lábios de frente, de perfil e a 45°.',
  'Remover o batom, higienizar com clorexidina e desenhar o contorno com a paciente.',
  'Aplicar o anestésico tópico. A profissional fica livre durante a espera de 20 minutos.',
  'Higienizar de novo, conferir o lote do ácido hialurônico e se há hialuronidase na sala.',
  'Aplicar em pequenas quantidades, do contorno para o corpo do lábio.',
  'Modelar com leve pressão e conferir a simetria com a paciente no espelho.',
  'Entregar as orientações pós-procedimento e marcar o retorno em 15 dias.',
];

const SKIN_CLEANING_PROTOCOL = [
  'Conferir a ficha de saúde e as alergias.',
  'Higienizar e fazer a esfoliação suave.',
  'Aplicar o emoliente e cobrir com filme por 10 minutos.',
  'Extrair os comedões com luvas e gaze, sem forçar lesões inflamadas.',
  'Aplicar a loção antisséptica e a máscara calmante por 15 minutos.',
  'Finalizar com hidratante e protetor solar.',
  'Orientar a paciente a não usar ácidos por 3 dias.',
];

/** O catálogo da Clínica Modelo, como nas telas. */
export const EXAMPLE_SERVICES: readonly ExampleService[] = [
  {
    ...{ key: 'avaliacao-facial', name: 'Avaliação facial' },
    ...{ category: 'Facial', minutes: 30, reais: 150 },
    ...{ consultation: 'EVALUATION', online: true },
  },
  {
    ...{ key: 'peeling-quimico', name: 'Peeling químico' },
    ...{ category: 'Facial', minutes: 45, reais: 250, returnDays: 60 },
  },
  {
    ...{ key: 'limpeza-de-pele', name: 'Limpeza de pele' },
    ...{ category: 'Facial', minutes: 60, reais: 180 },
    ...{ online: true, prep: 15 },
    protocol: {
      ...{ updatedAt: '2026-12-05T13:00:00Z', steps: SKIN_CLEANING_PROTOCOL },
    },
  },
  {
    ...{ key: 'microagulhamento', name: 'Microagulhamento' },
    ...{ category: 'Facial', minutes: 60, reais: 500 },
  },
  {
    ...{ key: 'tratamento-de-acne', name: 'Tratamento de acne' },
    ...{ category: 'Facial', minutes: 45, reais: 150, sessions: 6 },
  },
  {
    ...{ key: 'avaliacao-corporal', name: 'Avaliação corporal' },
    ...{ category: 'Corporal', minutes: 30, reais: 0 },
    ...{ consultation: 'EVALUATION', online: true, hidePrice: true },
  },
  {
    ...{ key: 'drenagem-linfatica', name: 'Drenagem linfática' },
    ...{ category: 'Corporal', minutes: 50, reais: 150, sessions: 10 },
    ...{ online: true, hidePrice: true },
  },
  {
    ...{ key: 'massagem-modeladora', name: 'Massagem modeladora' },
    ...{ category: 'Corporal', minutes: 50, reais: 200, sessions: 8 },
  },
  {
    ...{ key: 'criolipolise', name: 'Criolipólise' },
    ...{ category: 'Corporal', minutes: 60, reais: 600 },
  },
  {
    ...{ key: 'radiofrequencia', name: 'Radiofrequência corporal' },
    ...{ category: 'Corporal', minutes: 40, reais: 300 },
  },
  {
    ...{ key: 'depilacao-axilas', name: 'Depilação a laser (axilas)' },
    ...{ category: 'Corporal', minutes: 30, reais: 120, online: true },
  },
  {
    ...{ key: 'toxina-botulinica', name: 'Toxina botulínica' },
    ...{ category: 'Injetáveis', minutes: 45, reais: 1200, returnDays: 15 },
  },
  {
    ...{ key: 'preenchimento-labial', name: 'Preenchimento labial' },
    ...{ category: 'Injetáveis', minutes: 60, reais: 1350 },
    ...{ wait: [25, 20], color: '#D6457A' },
    pre: 'Evite álcool e anti-inflamatórios por 3 dias antes, se o seu médico permitir. Venha sem batom e avise se tiver herpes labial.',
    post: 'Não massageie nem aperte os lábios e evite sauna, calor forte e exercícios por 24 horas. Inchaço e roxos leves são normais nos primeiros dias.',
    protocol: { updatedAt: '2026-12-02T13:00:00Z', steps: FILLER_PROTOCOL },
  },
  {
    ...{ key: 'bioestimulador', name: 'Bioestimulador de colágeno' },
    ...{ category: 'Injetáveis', minutes: 60, reais: 950 },
  },
  {
    ...{ key: 'skinbooster', name: 'Skinbooster' },
    ...{ category: 'Injetáveis', minutes: 45, reais: 650, returnDays: 90 },
  },
  {
    ...{ key: 'retorno', name: 'Retorno', consultation: 'RETURN' },
    ...{ category: 'Outros', minutes: 30, reais: 0 },
  },
  {
    ...{ key: 'peeling-de-diamante', name: 'Peeling de diamante' },
    ...{ category: 'Facial', minutes: 40, reais: 160 },
    inactiveSince: '2026-09-15T13:00:00Z',
  },
];

export const serviceId = (key: string) => seedId(`service:modelo:${key}`);

/** O serviço como nas telas, fora o nome e a categoria. */
function columnsOf(service: ExampleService) {
  const [waitStartMinutes, waitDurationMinutes] = service.wait ?? [null, null];
  const { inactiveSince, protocol } = service;
  return {
    kind: service.consultation ? 'CONSULTATION' : 'PROCEDURE',
    consultationKind: service.consultation ?? null,
    durationMinutes: service.minutes,
    priceCents: service.reais * 100,
    color: service.color ?? COLORS[service.category] ?? OTHER_COLOR,
    prepMinutes: service.prep ?? 0,
    ...{ waitStartMinutes, waitDurationMinutes },
    showOnline: service.online ?? false,
    showPriceOnline: !service.hidePrice,
    returnAfterDays: service.returnDays ?? null,
    suggestedSessions: service.sessions ?? null,
    preInstructions: service.pre ?? null,
    postInstructions: service.post ?? null,
    isActive: !inactiveSince,
    deactivatedAt: inactiveSince ? new Date(inactiveSince) : null,
    ...protocolColumns(
      (protocol?.steps ?? []).map((text, i) => ({
        id: seedId(`service:modelo:${service.key}:step:${i + 1}`),
        text,
      })),
      userId('ana'),
      protocol && new Date(protocol.updatedAt),
    ),
  } satisfies Partial<Prisma.ServiceUncheckedCreateInput>;
}

/** As 5 categorias com os nomes de sempre, e o id de cada uma. */
async function restoreCategories(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<Map<CategoryName, string>> {
  const ids = new Map<CategoryName, string>();
  for (const { sortOrder, name } of INITIAL_CATEGORIES) {
    const key = { clinicId: id, sortOrder };
    const category = await tx.serviceCategory.upsert({
      where: { clinicId_sortOrder: key },
      create: { ...key, name },
      update: { name },
      select: { id: true },
    });
    ids.set(name, category.id);
  }
  return ids;
}

/**
 * Os nomes dos exemplos. Se um serviço cadastrado pela pessoa já usa um deles,
 * o dela fica como está, e o exemplo ganha "(exemplo)".
 */
async function freeNames(
  tx: Prisma.TransactionClient,
  taken: string[],
): Promise<string[]> {
  const used = new Set(await nameKeys(tx, taken));
  const names: string[] = [];
  for (const { name } of EXAMPLE_SERVICES) {
    let candidate = name;
    for (let n = 1; ; n += 1) {
      const [key] = await nameKeys(tx, [candidate]);
      if (!used.has(key)) {
        used.add(key);
        break;
      }
      candidate = `${name} (exemplo${n > 1 ? ` ${n}` : ''})`;
    }
    names.push(candidate);
  }
  return names;
}

/**
 * O catálogo da Clínica Modelo e as categorias de todas as clínicas de exemplo.
 * Os serviços que a pessoa cadastrou ficam.
 */
export const services: SeedPart = {
  name: 'serviços',
  async run({ tx }) {
    const modelo = clinicId('modelo');
    for (const id of [...EXAMPLE_CLINICS.map(clinicId), NEW_CLINIC_ID]) {
      if (id !== modelo) await restoreCategories(tx, id);
    }
    const categories = await restoreCategories(tx, modelo);
    const ids = EXAMPLE_SERVICES.map(({ key }) => serviceId(key));
    // Os exemplos largam os nomes de agora, que podem ter trocado entre si.
    for (const id of ids) {
      await tx.service.updateMany({ where: { id }, data: { name: id } });
    }
    const others = await tx.service.findMany({
      where: { clinicId: modelo, id: { notIn: ids } },
      select: { name: true },
    });
    const names = await freeNames(
      tx,
      others.map(({ name }) => name),
    );
    for (const [i, service] of EXAMPLE_SERVICES.entries()) {
      const data = {
        ...{ clinicId: modelo, name: names[i], ...columnsOf(service) },
        categoryId: categories.get(service.category) as string,
      };
      await tx.service.upsert({
        where: { id: ids[i] },
        create: { id: ids[i], ...data },
        update: data,
      });
    }
    return ids.length;
  },
};
