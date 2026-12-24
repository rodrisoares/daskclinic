import { PLATFORM_ROOT } from '@/lib/navigation/profile-menus';

export const CLINICS_PATH = `${PLATFORM_ROOT}/clinicas`;
export const NEW_CLINIC_PATH = `${CLINICS_PATH}/nova`;
export const PRICES_PATH = `${PLATFORM_ROOT}/planos`;
export const DOCUMENTS_PATH = `${PLATFORM_ROOT}/documentos`;

export const clinicPath = (id: string): string =>
  `${CLINICS_PATH}/${encodeURIComponent(id)}`;

/** A entrada do acesso de suporte numa clínica. */
export const supportPath = (clinicId: string): string =>
  `${clinicPath(clinicId)}/suporte`;

/** O texto da busca do topo, no endereço da lista. */
export const SEARCH_PARAM = 'busca';

export const clinicsSearchPath = (search: string): string =>
  search
    ? `${CLINICS_PATH}?${new URLSearchParams({ [SEARCH_PARAM]: search }).toString()}`
    : CLINICS_PATH;
