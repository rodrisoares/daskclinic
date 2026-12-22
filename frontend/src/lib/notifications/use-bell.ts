import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/lib/session/session';
import { BELL_KEY, notificationsApi } from './notifications-api';

/**
 * O sino: os avisos mais recentes e os não lidos de cada clínica. Quem o mantém
 * em dia é o `useLiveNotifications()`, na moldura.
 */
export function useBell(refetchInterval?: number | false) {
  const { status } = useSession();
  return useQuery({
    queryKey: BELL_KEY,
    queryFn: ({ signal }) => notificationsApi.bell(signal),
    enabled: status === 'in',
    refetchInterval,
  });
}

export const unreadText = (count: number): string =>
  count === 1 ? '1 aviso não lido' : `${count} avisos não lidos`;
