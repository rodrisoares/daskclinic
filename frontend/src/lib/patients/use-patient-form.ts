import { useWatch } from 'react-hook-form';
import type { UseFormReturn } from 'react-hook-form';
import { readCpf, readPhone, typedAge } from './patient-form';
import type { PatientValues } from './patient-form';
import type { PatientFields } from './patients-api';
import { usePatientCheck } from './use-patients';

export type PatientForm = UseFormReturn<PatientValues, unknown, PatientFields>;

/** De quem já são o celular e o CPF que estão nos campos. */
export function useOwners(form: PatientForm, exceptId?: string) {
  const [phone, cpf] = useWatch({
    control: form.control,
    name: ['phone', 'cpf'],
  });
  const query = usePatientCheck({
    phone: readPhone(phone),
    cpf: readCpf(cpf),
    ...(exceptId && { exceptId }),
  });
  return {
    phoneOwners: query.data?.phoneOwners ?? [],
    cpfOwner: query.data?.cpfOwner ?? null,
  };
}

/** Se quem está no formulário é menor de idade, pela data digitada. */
export function useTypedAge(form: PatientForm, today: string): number | null {
  const birthDate = useWatch({ control: form.control, name: 'birthDate' });
  return typedAge(birthDate, today);
}
