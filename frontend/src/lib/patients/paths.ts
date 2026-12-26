export const PATIENTS_PATH = '/app/pacientes';
export const INCOMPLETE_PATH = `${PATIENTS_PATH}/incompletos`;

/** A página de um paciente. */
export const patientPath = (id: string): string =>
  `${PATIENTS_PATH}/${encodeURIComponent(id)}`;
