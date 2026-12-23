import { ENTRY } from '@/lib/navigation/entry-paths';
import { useSession } from '@/lib/session/session';
import { hasSignedInMark } from '@/lib/session/signed-in-mark';

/**
 * Se há alguém conectado e para onde vai o "Ir para o sistema". Sem resposta da
 * API, vale a marca deste navegador, e o login mostra a espera ou a falha.
 */
export function useSiteAccess(): { isSignedIn: boolean; systemPath: string } {
  const { status, destination } = useSession();
  const isWaiting = status === 'loading' || status === 'error';
  return {
    isSignedIn: status === 'in' || (isWaiting && hasSignedInMark()),
    systemPath: status === 'in' ? destination : ENTRY.login,
  };
}
