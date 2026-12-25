import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDebounced } from '@/hooks/use-debounced';
import { isSlugFormat } from '@/lib/clinic-settings/clinic-profile';
import { clinicSettingsApi } from '@/lib/clinic-settings/clinic-settings-api';
import type { SlugStatus } from '@/lib/clinic-settings/clinic-settings-api';
import { useSession } from '@/lib/session/session';

export type SlugState =
  | 'current'
  | 'invalid'
  | 'checking'
  | 'free'
  | 'taken'
  /** A conferência falhou. Quem confere de verdade é a gravação. */
  | 'unknown';

/** Se o nome escrito para o link está livre, conferido ao parar de digitar. */
export function useSlugCheck(typed: string, saved: string) {
  const client = useQueryClient();
  const clinicId = useSession().clinic?.id;
  const slug = typed.trim();
  const settled = useDebounced(slug, 400);
  const canAsk = slug !== saved && isSlugFormat(slug);
  const keyOf = (name: string) => ['slug-check', clinicId, saved, name];
  const { data, isError } = useQuery({
    queryKey: keyOf(slug),
    queryFn: ({ signal }) => clinicSettingsApi.checkSlug(slug, signal),
    enabled: canAsk && settled === slug,
    retry: false,
    staleTime: 30_000,
  });
  const answers: Record<SlugStatus, SlugState> = {
    CURRENT: 'current',
    FREE: 'free',
    TAKEN: 'taken',
  };
  const state: SlugState =
    slug === saved
      ? 'current'
      : !canAsk
        ? 'invalid'
        : data
          ? answers[data.status]
          : isError
            ? 'unknown'
            : 'checking';
  return {
    state,
    /** A gravação recusou o nome: alguém o pegou depois da conferência. */
    markTaken: () =>
      client.setQueryData(keyOf(slug), {
        status: 'TAKEN' satisfies SlugStatus,
      }),
  };
}
