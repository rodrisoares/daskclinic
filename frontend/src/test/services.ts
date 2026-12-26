import type {
  ServiceListItem,
  ServicesView,
  ServiceView,
} from '@/lib/services/services-api';

export const CATEGORIES = [
  { id: 'cat-facial', name: 'Facial' },
  { id: 'cat-corporal', name: 'Corporal' },
  { id: 'cat-injetaveis', name: 'Injetáveis' },
  { id: 'cat-capilar', name: 'Capilar' },
  { id: 'cat-outros', name: 'Outros' },
];

/** Um procedimento simples, menos o que o teste mudar. */
export const service = (changes: Partial<ServiceView> = {}): ServiceView => ({
  id: 'limpeza',
  name: 'Limpeza de pele',
  categoryId: 'cat-facial',
  kind: 'PROCEDURE',
  consultationKind: null,
  durationMinutes: 60,
  priceCents: 18000,
  color: '#D6457A',
  prepMinutes: 15,
  waitStartMinutes: null,
  waitDurationMinutes: null,
  showOnline: true,
  showPriceOnline: true,
  returnAfterDays: null,
  suggestedSessions: null,
  isActive: true,
  deactivatedAt: null,
  usage: { futureAppointments: 0, soldPackages: 0 },
  preInstructions: null,
  postInstructions: null,
  protocol: null,
  ...changes,
});

/** Um procedimento com espera, orientações e três passos. */
export const filler = (changes: Partial<ServiceView> = {}): ServiceView =>
  service({
    id: 'preenchimento',
    name: 'Preenchimento labial',
    categoryId: 'cat-injetaveis',
    priceCents: 135000,
    prepMinutes: 0,
    waitStartMinutes: 25,
    waitDurationMinutes: 20,
    showOnline: false,
    preInstructions: 'Venha sem batom.',
    protocol: {
      steps: [
        { id: 'p1', text: 'Conferir a anamnese.' },
        { id: 'p2', text: 'Fotografar os lábios.' },
        { id: 'p3', text: 'Aplicar o anestésico.' },
      ],
      updatedAt: '2026-12-02T15:00:00.000Z',
      updatedByName: 'Ana Lima',
    },
    ...changes,
  });

const inactive: ServiceListItem = service({
  id: 'diamante',
  name: 'Peeling de diamante',
  priceCents: 16000,
  prepMinutes: 0,
  showOnline: false,
  isActive: false,
  deactivatedAt: '2026-09-15T15:00:00.000Z',
});

const evaluation: ServiceListItem = service({
  id: 'avaliacao',
  name: 'Avaliação corporal',
  categoryId: 'cat-corporal',
  kind: 'CONSULTATION',
  consultationKind: 'EVALUATION',
  durationMinutes: 30,
  priceCents: 0,
  prepMinutes: 0,
  showPriceOnline: false,
});

export const servicesView = (
  changes: Partial<ServicesView> = {},
): ServicesView => ({
  categories: CATEGORIES,
  services: [evaluation, service(), inactive, filler()],
  ...changes,
});
