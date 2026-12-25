import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '@/lib/session/session';
import { clinicSettingsApi } from './clinic-settings-api';

const settingsKey = (clinicId: string | undefined, part: string) => [
  'clinic-settings',
  clinicId ?? '',
  part,
];

/**
 * Uma parte das configurações da clínica aberta. O `save` faz uma gravação e põe
 * na tela o que ela devolve.
 */
function useSettings<View>(
  part: string,
  read: (signal: AbortSignal) => Promise<View>,
) {
  const client = useQueryClient();
  const queryKey = settingsKey(useSession().clinic?.id, part);
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => read(signal),
    staleTime: 0,
  });
  const save = async (action: () => Promise<View>): Promise<View> => {
    const next = await action();
    // Uma busca que saiu antes traria os dados de antes.
    await client.cancelQueries({ queryKey });
    client.setQueryData(queryKey, next);
    return next;
  };
  return { query, save };
}

export const useClinicProfile = () =>
  useSettings('profile', clinicSettingsApi.profile);

export const useClinicHours = () =>
  useSettings('hours', clinicSettingsApi.hours);

export const useClinicParameters = () =>
  useSettings('parameters', clinicSettingsApi.parameters);
