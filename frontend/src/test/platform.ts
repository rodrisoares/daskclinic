import type {
  ClinicDetail,
  ClinicMember,
  ClinicsList,
  ClinicSummary,
  HolderInvite,
} from '@/lib/platform/clinics-api';
import type {
  AcceptanceClinic,
  AcceptancePerson,
  DocumentText,
  DocumentVersion,
  DocumentView,
} from '@/lib/platform/documents-api';
import type { PlatformPrices, PriceTableView } from '@/lib/platform/prices-api';
import { addDays } from '@/lib/notifications/notification-times';
import { platformDay } from '@/lib/platform/platform-days';
import { endOfDayIn } from './subscription';

/** O dia de hoje em Brasília, mais alguns: "aaaa-mm-dd". */
export const dayIn = (days: number) => addDays(platformDay(Date.now()), days);

/** O começo de um dia em Brasília, contado de hoje. */
export const startOfDayIn = (days: number) => `${dayIn(days)}T03:00:00.000Z`;

/** Uma clínica da lista, ativa e sem nada de urgente. */
export const clinicSummary = (
  changes: Partial<ClinicSummary> = {},
): ClinicSummary => ({
  id: 'modelo',
  name: 'Clínica Modelo',
  type: 'FACIAL_AND_BODY',
  timezone: 'America/Sao_Paulo',
  holder: { name: 'Ana Lima', email: 'ana@exemplo.com' },
  holderInvite: null,
  situation: 'ACTIVE',
  cycle: 'MONTHLY',
  monthlyCents: 14860,
  seats: 4,
  usedSeats: 3,
  createdAt: '2026-09-01T15:00:00.000Z',
  createdByPlatform: false,
  lastActivityAt: null,
  trialEndsAt: null,
  graceEndsAt: null,
  readOnlySince: null,
  readOnlyBecause: null,
  blocked: null,
  canceledAt: null,
  purgeAt: null,
  ...changes,
});

export const holderInvite = (
  changes: Partial<HolderInvite> = {},
): HolderInvite => ({
  id: 'convite',
  name: 'Simone Barros',
  email: 'simone@exemplo.com',
  status: 'PENDING',
  sentAt: startOfDayIn(0),
  expiresAt: endOfDayIn(7),
  newInviteRequestedAt: null,
  resendInSeconds: 0,
  ...changes,
});

/** A que a equipe criou e que espera o aceite. */
export const invitedClinic = (changes: Partial<HolderInvite> = {}) => ({
  id: 'essenza',
  name: 'Essenza Estética',
  holder: null,
  holderInvite: holderInvite(changes),
  situation: 'TRIAL' as const,
  usedSeats: 0,
  createdByPlatform: true,
});

export const clinicsList = (
  items: ClinicSummary[] = [clinicSummary()],
  changes: Partial<ClinicsList> = {},
): ClinicsList => ({
  items,
  total: items.length,
  counts: {
    ...{ ALL: items.length, TRIAL: 0, ACTIVE: items.length, PAST_DUE: 0 },
    ...{ READ_ONLY: 0, BLOCKED: 0, CANCELED: 0 },
  },
  attention: { trials: [], graces: [], fresh: [] },
  ...changes,
});

export const clinicMember = (
  changes: Partial<ClinicMember> = {},
): ClinicMember => ({
  id: 'ana',
  name: 'Ana Lima',
  email: 'ana@exemplo.com',
  role: 'OWNER',
  photo: null,
  isHolder: true,
  alsoAttends: true,
  takesSeat: true,
  isActive: true,
  canBeViewed: true,
  twoFactorEnabled: true,
  lastAccessAt: null,
  deactivatedAt: null,
  pendingEmail: null,
  ...changes,
});

export const clinicDetail = (
  changes: Partial<ClinicDetail> = {},
): ClinicDetail => ({
  ...clinicSummary(),
  createdByName: null,
  baseCents: 7990,
  seatCents: 2290,
  priceTableNumber: 2,
  trialStartedAt: '2026-09-01T15:00:00.000Z',
  seatHolders: [
    { name: 'Ana Lima', kind: 'member' },
    { name: 'Marina Castro', kind: 'invite' },
  ],
  lastSeatChange: null,
  priceChange: null,
  members: [
    clinicMember(),
    clinicMember({
      ...{ id: 'carla', name: 'Carla Souza', email: 'carla@exemplo.com' },
      ...{ role: 'PROFESSIONAL', isHolder: false, twoFactorEnabled: false },
    }),
  ],
  invites: [],
  legal: [
    {
      kind: 'TERMS_OF_USE',
      version: 2,
      effectiveAt: '2026-12-08T03:00:00.000Z',
      people: [
        {
          ...{ memberId: 'ana', name: 'Ana Lima', role: 'OWNER' },
          ...{ isHolder: true, acceptedAt: '2026-12-08T15:00:00.000Z' },
        },
        {
          ...{ memberId: 'carla', name: 'Carla Souza', role: 'PROFESSIONAL' },
          ...{ isHolder: false, acceptedAt: null },
        },
      ],
    },
  ],
  history: [
    {
      ...{ id: 'h1', at: '2026-12-08T15:00:00.000Z' },
      ...{ action: 'clinic.seats_changed', actorName: 'Bruno Teixeira' },
      ...{ byPlatform: true, subjectName: null, reason: 'Pedido por chamado.' },
      details: { from: 3, to: 4 },
    },
  ],
  can: { block: true, unblock: false, extendTrial: false, changeSeats: true },
  ...changes,
});

export const priceTable = (
  changes: Partial<PriceTableView> = {},
): PriceTableView => ({
  id: 't2',
  number: 2,
  baseMonthlyCents: 7990,
  seatMonthlyCents: 2290,
  semiannualDiscountPct: 10,
  annualDiscountPct: 25,
  validFrom: '2026-09-01T03:00:00.000Z',
  existingClinicsFrom: '2026-10-01T03:00:00.000Z',
  createdAt: '2026-09-01T11:00:00.000Z',
  createdByName: 'Bruno Teixeira',
  canceledAt: null,
  canceledByName: null,
  status: 'IN_FORCE',
  ...changes,
});

/** A Tabela 3, para daqui a 10 dias, e a 120 para as clínicas atuais. */
export const nextTable = (changes: Partial<PriceTableView> = {}) =>
  priceTable({
    ...{ id: 't3', number: 3, status: 'SCHEDULED' },
    ...{ baseMonthlyCents: 8990, seatMonthlyCents: 2490 },
    validFrom: startOfDayIn(10),
    existingClinicsFrom: startOfDayIn(120),
    createdAt: new Date().toISOString(),
    ...changes,
  });

export const platformPrices = (
  changes: Partial<PlatformPrices> = {},
): PlatformPrices => ({
  current: priceTable(),
  change: null,
  canPrepare: true,
  earliestExistingFrom: dayIn(30),
  today: dayIn(0),
  history: [priceTable()],
  ...changes,
});

export const scheduledPrices = (): PlatformPrices =>
  platformPrices({
    change: { table: nextTable(), replaces: priceTable(), canCancel: true },
    canPrepare: false,
    history: [nextTable(), priceTable()],
  });

export const documentVersion = (
  changes: Partial<DocumentVersion> = {},
): DocumentVersion => ({
  id: 'termos-2',
  version: 2,
  effectiveAt: '2026-12-08T03:00:00.000Z',
  status: 'IN_FORCE',
  changeSummary: 'Inclui as regras do vale-presente.',
  changeItems: [{ title: 'Vale-presente', text: 'Como ele é usado.' }],
  isProvisional: true,
  createdAt: '2026-11-24T13:30:00.000Z',
  createdByName: 'Bruno Teixeira',
  updatedAt: null,
  updatedByName: null,
  acceptedPeople: 2,
  acceptedClinics: 2,
  ...changes,
});

/** Os quatro documentos, com o Contrato já agendado. */
export const documentViews = (): DocumentView[] => {
  const totals = {
    ...{ people: 4, acceptedPeople: 2, clinics: 3 },
    ...{ completeClinics: 1, partialClinics: 1, emptyClinics: 1 },
  };
  const first = (id: string) =>
    documentVersion({ id, version: 1, changeSummary: 'Primeira versão.' });
  return [
    {
      kind: 'TERMS_OF_USE',
      totals,
      versions: [
        documentVersion(),
        documentVersion({
          ...{ id: 'termos-1', version: 1, status: 'REPLACED' },
          ...{ changeSummary: 'Primeira versão.', changeItems: [] },
        }),
      ],
    },
    { kind: 'PRIVACY_POLICY', totals, versions: [first('politica-1')] },
    {
      kind: 'DATA_PROCESSING_AGREEMENT',
      totals: { ...totals, completeClinics: 3 },
      versions: [
        documentVersion({
          ...{ id: 'contrato-2', status: 'SCHEDULED' },
          effectiveAt: startOfDayIn(12),
        }),
        first('contrato-1'),
      ],
    },
    { kind: 'LINK_PRIVACY_POLICY', totals: null, versions: [first('link-1')] },
  ];
};

export const documentText = (
  changes: Partial<DocumentText> = {},
): DocumentText => ({
  ...documentVersion(),
  kind: 'TERMS_OF_USE',
  body: '## Uso\n\nCada pessoa tem o seu login.\n\n## Vale-presente\n\nVale por 6 meses.',
  previousBody: '## Uso\n\nCada pessoa tem o seu login.',
  ...changes,
});

const acceptancePerson = (
  changes: Partial<AcceptancePerson>,
): AcceptancePerson => ({
  userId: 'ana',
  name: 'Ana Lima',
  role: 'OWNER',
  isHolder: true,
  acceptedAt: '2026-12-08T15:00:00.000Z',
  lastAccessAt: null,
  ...changes,
});

/** Três clínicas: todos, falta alguém e ninguém. A Ana está em duas. */
export const acceptanceClinics = (): AcceptanceClinic[] => [
  {
    ...{ id: 'jardins', name: 'Clínica Jardins', holderName: 'Ana Lima' },
    ...{ situation: 'ACTIVE', accepted: 1, total: 1 },
    people: [acceptancePerson({})],
  },
  {
    ...{ id: 'modelo', name: 'Clínica Modelo', holderName: 'Ana Lima' },
    ...{ situation: 'ACTIVE', accepted: 1, total: 2 },
    people: [
      acceptancePerson({}),
      acceptancePerson({
        ...{ userId: 'paulo', name: 'Paulo Reis', role: 'PROFESSIONAL' },
        ...{ isHolder: false, acceptedAt: null },
      }),
    ],
  },
  {
    ...{ id: 'glow', name: 'Studio Glow', holderName: 'Cris Dutra' },
    ...{ situation: 'READ_ONLY', accepted: 0, total: 1 },
    people: [
      acceptancePerson({
        ...{ userId: 'cris', name: 'Cris Dutra', acceptedAt: null },
      }),
    ],
  },
];
