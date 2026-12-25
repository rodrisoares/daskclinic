import { useEffect, useRef, useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { clinicSettingsApi } from '@/lib/clinic-settings/clinic-settings-api';
import type { ProfileValues } from '@/lib/clinic-settings/clinic-profile';
import { onlyDigits } from '@/lib/format/format';

const FILLED = ['street', 'district', 'city', 'state'] as const;
type Address = Pick<ProfileValues, (typeof FILLED)[number]>;

const HINT = 'Ao digitar o CEP, a rua, o bairro e a cidade se preenchem.';
const MESSAGES = {
  FOUND: HINT,
  LOADING: 'Buscando o endereço...',
  NOT_FOUND:
    'CEP não encontrado. Confira os números ou preencha o endereço à mão.',
  UNAVAILABLE: 'Não deu para buscar o endereço agora. Preencha à mão.',
};

const addressOf = ({ street, district, city, state }: Address): Address => ({
  street,
  district,
  city,
  state,
});

/**
 * Preenche o endereço quando o CEP fica completo. O que a pessoa mudar durante a
 * busca não é trocado. De volta ao CEP salvo, o endereço salvo volta também.
 */
export function useAddressLookup<Output>(
  form: UseFormReturn<ProfileValues, unknown, Output>,
  postalCode: string,
  saved: ProfileValues,
): string {
  const { getValues, setValue } = form;
  const digits = onlyDigits(postalCode);
  const savedDigits = onlyDigits(saved.postalCode);
  /** A resposta da última busca, e de qual CEP ela é. */
  const [answer, setAnswer] = useState<{
    digits: string;
    status: keyof typeof MESSAGES;
  } | null>(null);
  const filled = useRef<Address | null>(null);
  const savedRef = useRef(saved);
  useEffect(() => {
    savedRef.current = saved;
  });

  useEffect(() => {
    if (digits.length !== 8) return;
    /** Troca só o que ainda está como em `from`. */
    const fill = (from: Address, to: Address) => {
      for (const field of FILLED) {
        if (getValues(field) !== from[field]) continue;
        setValue(field, to[field], { shouldDirty: true });
      }
    };
    if (digits === savedDigits) {
      if (filled.current) fill(filled.current, addressOf(savedRef.current));
      filled.current = null;
      return;
    }
    let isCurrent = true;
    const before = addressOf(getValues());
    const look = async () => {
      setAnswer({ digits, status: 'LOADING' });
      const found = await clinicSettingsApi
        .postalCode(digits)
        .catch(() => ({ status: 'UNAVAILABLE' as const }));
      if (!isCurrent) return;
      setAnswer({ digits, status: found.status });
      if (found.status !== 'FOUND') return;
      const { current: kept } = savedRef;
      const next = addressOf({ ...found });
      for (const field of ['street', 'district'] as const) {
        // O CEP único de uma cidade não diz a rua: a digitada fica.
        if (!next[field] && before[field] !== kept[field]) {
          next[field] = before[field];
        }
      }
      fill(before, next);
      filled.current = next;
    };
    void look();
    return () => {
      isCurrent = false;
    };
  }, [digits, savedDigits, getValues, setValue]);

  return answer?.digits === digits && digits !== savedDigits
    ? MESSAGES[answer.status]
    : HINT;
}
