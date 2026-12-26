import type {
  ClinicHours,
  ClinicProfile,
} from '@/lib/clinic-settings/clinic-settings-api';

/** Uma clínica com tudo preenchido, menos o que o teste mudar. */
export const clinicProfile = (
  changes: Partial<ClinicProfile> = {},
): ClinicProfile => ({
  name: 'Clínica Modelo',
  type: 'FACIAL_AND_BODY',
  documentType: 'CNPJ',
  document: '11222333000181',
  brandColor: '#1976D2',
  phone: '11987654321',
  instagram: null,
  postalCode: '01310100',
  street: 'Avenida Paulista',
  number: '1000',
  complement: null,
  district: 'Bela Vista',
  city: 'São Paulo',
  state: 'SP',
  timezone: 'America/Sao_Paulo',
  slug: 'clinica-modelo',
  slugChange: { left: 3, nextAt: null },
  logo: { version: 'v1' },
  ...changes,
});

const open = [{ opensAt: '08:00', closesAt: '18:00' }];

export const clinicHours = (
  changes: Partial<ClinicHours> = {},
): ClinicHours => ({
  today: '2026-12-25',
  week: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    weekday,
    periods: weekday < 6 ? open : [],
  })),
  nationalHolidays: [
    ...[
      ['n1', '2026-12-25', 'Natal'],
      ['n2', '2027-01-01', 'Confraternização Universal'],
      ['n3', '2027-03-26', 'Sexta-feira Santa'],
      ['n4', '2027-04-21', 'Tiradentes'],
      ['n5', '2027-05-01', 'Dia do Trabalho'],
      ['n6', '2027-09-07', 'Independência do Brasil'],
    ].map(([id, date, name]) => ({ id, date, name, isClosed: true })),
  ],
  localHolidays: [
    {
      id: 'l1',
      date: '2027-01-25',
      name: 'Aniversário de São Paulo',
      scope: 'MUNICIPAL',
    },
  ],
  recesses: [],
  schedules: [],
  ...changes,
});
