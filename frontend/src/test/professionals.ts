import type { WeekDay } from '@/lib/clinic-settings/clinic-settings-api';
import type {
  MyProfessionalView,
  OwnProtocol,
  Professional,
  ProfessionalsView,
} from '@/lib/professionals/professionals-api';
import type { ServicePerformer } from '@/lib/services/services-api';
import { CATEGORIES } from './services-categories';

const period = (opensAt: string, closesAt: string) => ({ opensAt, closesAt });

/** Seg a sex, 08:00 às 19:00; sábado, até 13:00; domingo, fechada. */
export const CLINIC_WEEK: WeekDay[] = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
  weekday,
  periods:
    weekday < 6
      ? [period('08:00', '19:00')]
      : weekday === 6
        ? [period('08:00', '13:00')]
        : [],
}));

const WORK_WEEK: WeekDay[] = CLINIC_WEEK.map(({ weekday }) => ({
  weekday,
  periods:
    weekday < 6 ? [period('08:00', '12:00'), period('13:00', '17:00')] : [],
}));

export const EMPTY_WEEK: WeekDay[] = CLINIC_WEEK.map(({ weekday }) => ({
  weekday,
  periods: [],
}));

/** Carla, com a grade e dois serviços, menos o que o teste mudar. */
export const professional = (
  changes: Partial<Professional> = {},
): Professional => ({
  id: 'pro-carla',
  memberId: 'membro-carla',
  userId: 'carla',
  name: 'Carla Souza',
  displayName: 'Dra. Carla Souza',
  specialty: 'Biomédica esteta',
  council: null,
  color: '#1976D2',
  photo: null,
  role: 'PROFESSIONAL',
  isHolder: false,
  isMe: false,
  joinedAt: '2026-03-10T15:00:00.000Z',
  showOnline: true,
  week: WORK_WEEK,
  serviceIds: ['limpeza', 'preenchimento'],
  missingCouncil: true,
  ...changes,
});

export const ana = (changes: Partial<Professional> = {}): Professional =>
  professional({
    id: 'pro-ana',
    memberId: 'membro-ana',
    userId: 'ana',
    name: 'Ana Lima',
    displayName: 'Dra. Ana Lima',
    council: 'CRBM 12345',
    color: '#D6457A',
    role: 'OWNER',
    isHolder: true,
    isMe: true,
    serviceIds: ['preenchimento'],
    missingCouncil: false,
    ...changes,
  });

export const professionalsView = (
  changes: Partial<ProfessionalsView> = {},
): ProfessionalsView => ({
  professionals: [ana(), professional()],
  categories: CATEGORIES,
  services: [
    {
      id: 'limpeza',
      name: 'Limpeza de pele',
      categoryId: 'cat-facial',
      isActive: true,
      own: [],
    },
    {
      id: 'preenchimento',
      name: 'Preenchimento labial',
      categoryId: 'cat-injetaveis',
      isActive: true,
      own: [
        {
          professionalId: 'pro-carla',
          priceCents: 120000,
          durationMinutes: null,
        },
      ],
    },
    {
      id: 'diamante',
      name: 'Peeling de diamante',
      categoryId: 'cat-facial',
      isActive: false,
      own: [],
    },
  ],
  clinicWeek: CLINIC_WEEK,
  ...changes,
});

const step = (id: string, text: string) => ({ id, text });

/** A versão da Carla para o preenchimento de `filler()`. */
export const ownVersion = (
  changes: Partial<OwnProtocol> = {},
): OwnProtocol => ({
  steps: [
    step('v1', 'Conferir a anamnese.'),
    step('v2', 'Fotografar de frente.'),
    step('v3', 'Aplicar o anestésico.'),
  ],
  updatedAt: '2026-11-25T15:00:00.000Z',
  updatedByName: 'Carla Souza',
  updatedByMe: false,
  isOutdated: false,
  seenSteps: [
    step('p1', 'Conferir a anamnese.'),
    step('p2', 'Fotografar os lábios.'),
    step('p3', 'Aplicar o anestésico.'),
  ],
  ...changes,
});

/** A clínica mudou o passo 2 e criou o 3 depois da versão. */
export const outdatedVersion = (
  changes: Partial<OwnProtocol> = {},
): OwnProtocol =>
  ownVersion({
    isOutdated: true,
    seenSteps: [
      step('p1', 'Conferir a anamnese.'),
      step('p2', 'Fotografar de frente.'),
    ],
    ...changes,
  });

/** Alguém com agenda, num serviço. */
export const performer = (
  changes: Partial<ServicePerformer> = {},
): ServicePerformer => ({
  id: 'pro-carla',
  displayName: 'Dra. Carla Souza',
  name: 'Carla Souza',
  color: '#1976D2',
  photo: null,
  performs: true,
  isMe: false,
  priceCents: null,
  durationMinutes: null,
  version: null,
  ...changes,
});

export const performerAna = (
  changes: Partial<ServicePerformer> = {},
): ServicePerformer =>
  performer({
    id: 'pro-ana',
    displayName: 'Dra. Ana Lima',
    name: 'Ana Lima',
    color: '#D6457A',
    isMe: true,
    ...changes,
  });

const clinicProtocol = {
  steps: [
    step('p1', 'Conferir a anamnese.'),
    step('p2', 'Fotografar os lábios.'),
    step('p3', 'Aplicar o anestésico.'),
  ],
  updatedAt: '2026-12-02T15:00:00.000Z',
  updatedByName: 'Ana Lima',
};

/** O Meu perfil da Carla: uma versão a conferir, uma da clínica e um sem protocolo. */
export const myProfessional = (
  changes: Partial<MyProfessionalView> = {},
): MyProfessionalView => ({
  professional: professional({ isMe: true }),
  clinicWeek: CLINIC_WEEK,
  holderName: 'Ana Lima',
  serviceNames: ['Limpeza de pele', 'Preenchimento labial'],
  protocols: [
    {
      serviceId: 'preenchimento',
      name: 'Preenchimento labial',
      clinic: clinicProtocol,
      own: outdatedVersion({ updatedByMe: true }),
    },
    {
      serviceId: 'limpeza',
      name: 'Limpeza de pele',
      clinic: clinicProtocol,
      own: null,
    },
    { serviceId: 'peeling', name: 'Peeling', clinic: null, own: null },
  ],
  ...changes,
});
