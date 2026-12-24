import { useSession } from '@/lib/session/session';

/** O super admin faz tudo; o atendente só vê, e sem os valores. */
export const useIsSuperAdmin = (): boolean =>
  useSession().session?.user.platformRole === 'SUPER_ADMIN';
