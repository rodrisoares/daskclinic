import { api } from '@/lib/api/client';
import { apiUrl } from '@/lib/api/api-url';
import type { ClinicType } from '@/lib/platform/clinics-api';

export type DocumentType = 'CNPJ' | 'CPF';

/** Os dados da clínica. O que ainda não foi preenchido vem `null`. */
export interface ClinicProfile {
  name: string;
  type: ClinicType | null;
  documentType: DocumentType | null;
  /** Sem a máscara. O CNPJ pode ter letras. */
  document: string | null;
  /** Sempre "#RRGGBB", em maiúsculas. */
  brandColor: string;
  phone: string | null;
  /** Só o nome de usuário, sem o "@". */
  instagram: string | null;
  postalCode: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  district: string | null;
  city: string | null;
  state: string | null;
  timezone: string;
  slug: string;
  /** Quantas trocas do nome no link ainda cabem, e quando a próxima libera. */
  slugChange: { left: number; nextAt: string | null };
  logo: { version: string } | null;
}

/** Só o que mudou. O documento e o tipo dele vão sempre juntos. */
export type ClinicProfileChanges = Partial<
  Omit<ClinicProfile, 'slugChange' | 'logo'>
>;

export type SlugStatus = 'CURRENT' | 'FREE' | 'TAKEN';

export type PostalCodeAnswer =
  | {
      status: 'FOUND';
      street: string;
      district: string;
      city: string;
      state: string;
    }
  | { status: 'NOT_FOUND' | 'UNAVAILABLE' };

export interface Period {
  /** "08:00", no relógio da clínica. */
  opensAt: string;
  closesAt: string;
}

export interface WeekDay {
  /** 1 é segunda, 7 é domingo. */
  weekday: number;
  /** Vazio: fechada. */
  periods: Period[];
}

export type HolidayScope = 'MUNICIPAL' | 'STATE';

export interface ClinicHours {
  /** O dia de hoje no fuso da clínica. */
  today: string;
  week: WeekDay[];
  nationalHolidays: {
    id: string;
    date: string;
    name: string;
    isClosed: boolean;
  }[];
  localHolidays: {
    id: string;
    date: string;
    name: string;
    scope: HolidayScope;
  }[];
  recesses: { id: string; startDate: string; endDate: string; name: string }[];
  /** A grade de quem tem agenda agora. */
  schedules: { professionalId: string; displayName: string; week: WeekDay[] }[];
}

export interface ClinicHoursChanges {
  week?: WeekDay[];
  nationalHolidays?: { id: string; isClosed: boolean }[];
  addLocalHolidays?: { date: string; name: string; scope: HolidayScope }[];
  addRecesses?: { startDate: string; endDate: string; name: string }[];
  removeClosureIds?: string[];
}

export interface ClinicParameters {
  /** Quantos minutos antes sai o aviso de paciente próxima do horário. */
  arrivalAlertMinutes: number;
}

const ROOT = '/clinic-settings';

/** As rotas das configurações da clínica aberta. Só para donos. */
export const clinicSettingsApi = {
  profile: (signal?: AbortSignal) =>
    api.get<ClinicProfile>(`${ROOT}/profile`, { signal }),
  saveProfile: (changes: ClinicProfileChanges) =>
    api.patch<ClinicProfile>(`${ROOT}/profile`, changes),
  checkSlug: (slug: string, signal?: AbortSignal) =>
    api.get<{ status: SlugStatus }>(`${ROOT}/slug-check`, {
      params: { slug },
      signal,
    }),
  postalCode: (postalCode: string) =>
    api.get<PostalCodeAnswer>(`${ROOT}/postal-code/${postalCode}`),
  sendLogo: (image: Blob) =>
    api.sendImage<ClinicProfile>(`${ROOT}/logo`, image),
  removeLogo: () => api.delete<ClinicProfile>(`${ROOT}/logo`),

  hours: (signal?: AbortSignal) =>
    api.get<ClinicHours>(`${ROOT}/hours`, { signal }),
  saveHours: (changes: ClinicHoursChanges) =>
    api.patch<ClinicHours>(`${ROOT}/hours`, changes),

  parameters: (signal?: AbortSignal) =>
    api.get<ClinicParameters>(`${ROOT}/parameters`, { signal }),
  saveParameters: (changes: ClinicParameters) =>
    api.patch<ClinicParameters>(`${ROOT}/parameters`, changes),
};

/** O endereço da imagem do logo. A versão muda a cada troca. */
export const logoUrl = (version: string): string =>
  apiUrl(`${ROOT}/logo?v=${encodeURIComponent(version)}`);
